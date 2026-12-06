---
title: Levar peças para outros modeladores de peças e trazê-las de volta
summary: Envie uma peça para outro modelador de peças como uma macro que a reconstrói com uma árvore de recursos viva. O STEP nomeado e a abertura da lista de recursos que outro modelador gravou ainda não foram implementados nesta versão.
keywords: macro, não implementado, swb, vba, árvore de recursos, ida e volta, exportar macro, cadcraft-sw.json, step nomeado, ap214, variáveis globais, equações, peça nativa
from: f2f5ac6d
---

O PartCraft pode abrir arquivos `.sldprt` e `.sldasm` por conta própria: as formas entram como triângulos, sem histórico de recursos ([Abrir arquivos .sldprt e .sldasm](topic:open-solidworks-files)). Para levar um histórico de recursos, o PartCraft usa macros, sem um formato que ninguém mais consegue ler:

- **Para fora:** uma macro (`.swb`, texto simples) que o SolidWorks executa para construir a peça por conta própria, recurso por recurso, com seus esboços, relações, cotas, variáveis globais e equações. Você obtém uma peça nativa com uma árvore de recursos viva, não um sólido morto.
- **De volta:** uma macro que você executa dentro do SolidWorks grava os recursos e as equações da peça em um arquivo `.cadcraft-sw.json`. Abrir esse arquivo no PartCraft ainda não está implementado nesta versão (precisa de um kernel exato).

:::warning
Nada disso foi testado no SolidWorks ainda. O SolidWorks roda somente no Windows e com licença, e o PartCraft nunca executou essas macros nele. As macros foram escritas a partir da documentação da API do SolidWorks e verificadas aqui quanto à estrutura. Espere relatar problemas; o registro que a macro grava diz qual passo falhou.
:::

O PartCraft não consegue gravar um arquivo `.sldprt`: esse formato é fechado. A macro é o caminho para obter uma peça nativa.

## Enviar uma peça como macro

1. Abra a peça.
2. Escolha {{ui:Exportar}}, depois {{ui:Macro para SolidWorks (.swb)}}. O PartCraft baixa `<peça>.swb`; a barra de status diz que foi "gravado sem o kernel exato".
3. Uma caixa de diálogo diz quantos recursos, variáveis globais e equações a macro constrói, e lista o que deixa de fora. Nenhum STEP vai junto nesta versão: use {{ui:Exportar}}, depois {{ui:STEP (facetado, kernel de malha)}} se precisar de um.
4. No SolidWorks, escolha **Ferramentas > Macro > Executar**, selecione o arquivo `.swb` e aguarde. Ele cria uma nova peça a partir do seu modelo padrão de peça, define milímetros e constrói cada recurso.
5. No fim, uma mensagem diz quantos passos foram feitos, quantos falharam e quantos coincidiram com o corpo do PartCraft. O registro completo, `<peça> log da macro.txt`, é gravado ao lado da macro.

O que a macro constrói:

| No PartCraft | Na nova peça |
|---|---|
| Esboço no plano Frontal, Superior ou Direito | Um esboço nesse plano, com suas linhas, arcos, círculos, pontos, relações e cotas (nomeados como no PartCraft, como `k7`) |
| Esboço em uma face | Um esboço na mesma face, escolhido por um ponto nela |
| Esboço em um plano fixo | Um plano de referência passando por três pontos, e o esboço sobre ele |
| Extrusão, corte (cego, através de tudo, plano médio, dois sentidos, conicidade) | Saliência por extrusão ou corte por extrusão |
| Revolução, corte por revolução | Revolução em torno da mesma linha de centro |
| Furo (simples, rebaixado, escareado, roscado) | Um ou dois cortes com seus próprios esboços (um furo roscado é o seu furo-guia; sem rosca) |
| Padrão linear e circular, espelho | Padrão linear, padrão circular, espelho (recursos ou o corpo) |
| Arredondamento, chanfro, casca | Arredondamento, chanfro e casca nas mesmas arestas e faces, escolhidos por pontos |
| Parâmetros e equações | Variáveis globais e equações nas cotas renomeadas |
| Recursos suprimidos, a barra de reversão | Suprimidos da mesma forma; a barra de reversão no mesmo lugar |

Depois de cada recurso sólido, a macro compara o volume e o tamanho do corpo com os do PartCraft. Quando diferem, ela inverte o sentido desse recurso uma vez e verifica de novo; se não melhora, desfaz a inversão e escreve "Verificar" no registro.

### O que fica de fora

A caixa de diálogo e o início da macro listam tudo o que não foi transportado, com o motivo. Hoje isso é: sólidos importados (insira o STEP), varreduras, lofts, saídas, eixos e pontos de referência, condições de fim "até", extrusão de apenas alguns contornos, e o que depende deles. Splines viram curvas por seus pontos. Esta versão não tem um kernel exato, então esboços em faces e os recursos que escolhem arestas ou faces também ficam de fora.

## Enviar um STEP nomeado

Ainda não implementado nesta versão: {{ui:STEP para SolidWorks (nomeado, AP214)}} precisa de um kernel exato, e escolhê-lo diz "STEP para SolidWorks: ainda não implementado. …". Com um kernel exato, o arquivo traz o nome da peça, milímetros e a cor da peça, e fica com Y para cima, como o SolidWorks mostra as peças (a exportação comum {{ui:STEP AP214 (sólido exato)}} fica com Z para cima). Letras acentuadas perdem os acentos no nome, e outros caracteres fora do ASCII puro viram `_`.

## Trazer uma peça de volta

Abrir o arquivo no PartCraft (passo 3) ainda não está implementado nesta versão: ele diz "Abrindo uma exportação do SolidWorks: ainda não implementado. …". O aplicativo de desenho CadCraft ainda abre o arquivo e aproveita os seus esboços.

1. Escolha {{ui:Arquivo}} > {{ui:Exportar}} > {{ui:Exportar macro para trazer peças de volta (.swb)}} para baixar `CadCraftExport.swb`, e coloque-o junto das suas peças.
2. No SolidWorks, abra a peça, escolha **Ferramentas > Macro > Executar** e selecione `CadCraftExport.swb`. Ele grava `<peça>.cadcraft-sw.json` ao lado da peça e não altera nada nela.
3. No PartCraft, escolha {{ui:Abrir}} e selecione esse arquivo, ou solte-o na vista 3D.
4. Com um kernel exato, o PartCraft reconstrói a peça recurso por recurso e mostra o que fez: por exemplo "5 de 5 recursos trazidos do SolidWorks (Flange.SLDPRT)", cada recurso que não pôde trazer ("Não trazido: Varredura1 (Varredura).") e se o volume confere com o que o SolidWorks gravou.
5. Salve como uma peça do PartCraft com {{ui:Salvar}}.

Os esboços caem em um plano base quando estão sobre um, na face plana correspondente da peça quando há uma (para que acompanhem edições posteriores), e em um plano fixo caso contrário. Arestas e faces de arredondamentos, chanfros e cascas são encontradas a partir de pontos e mantidas como referências nomeadas. Variáveis globais viram parâmetros (nomes com espaços recebem sublinhados: "Bolt count" vira `Bolt_count`) e equações viram equações nas mesmas cotas. Nada é adivinhado: o que não tem correspondência é listado.

O aplicativo de desenho CadCraft abre o mesmo arquivo e aproveita os seus esboços.

:::note
O formato é `cadcraft-sw-export` versão 1, JSON simples em milímetros e graus. Um arquivo de uma macro mais nova, ou que não seja válido, é recusado com o motivo.
:::

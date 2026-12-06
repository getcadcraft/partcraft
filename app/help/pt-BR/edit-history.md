---
title: Alterar uma peça pelo seu histórico
summary: Edite recursos e esboços depois de criados, suprima, reverta, insira recursos anteriores, reordene, renomeie e exclua, e desfaça qualquer uma dessas ações.
keywords: histórico, árvore de recursos, árvore de projeto, editar recurso, editar esboço, suprimir, reativar, rollback, reverter, avançar, reordenar, mover recurso, excluir, renomear, desfazer, refazer, reconstruir, regenerar, pai filho, peça grande, muitos recursos, reconstrução lenta, 750 recursos
from: ce9a398a
---

Uma peça do PartCraft é o seu histórico: a lista de planos, esboços e recursos à esquerda. O PartCraft reconstrói o sólido a partir do topo dessa lista sempre que algo muda. Alterar um número no início da lista altera tudo o que foi construído sobre ele.

## Editar um recurso

1. Clique no recurso no histórico (ou no esboço recuado abaixo dele).
2. Altere as suas configurações no painel direito. Cada alteração reconstrói na hora.

Não há OK nem Cancelar: cada alteração é aplicada. Se não gostar, pressione {{key:Mod+Z}}.

## Alterar quais arestas ou faces um arredondamento, chanfro ou casca usa

Clique duas vezes no recurso no histórico, ou selecione-o e escolha {{ui:Selecionar arestas}} (ou {{ui:Selecionar faces}}). Clique em arestas ou faces para adicioná-las ou removê-las, depois {{ui:Concluir}} ou {{key:Esc}}. Veja [Arredondar, chanfrar e tornar oco](topic:fillet-chamfer-shell).

## Editar um esboço

1. Clique duas vezes no esboço no histórico, ou selecione-o e escolha {{ui:Editar esboço}} no painel direito (ou {{ui:Esboço}} na barra de ferramentas).
2. A peça volta ao estado em que estava quando o esboço foi criado: os recursos posteriores ficam ocultos enquanto você edita.
3. Altere a geometria, as relações ou as cotas.
4. Feche o esboço. A peça inteira é reconstruída com a alteração.

Para alterar apenas uma medida, não é preciso abrir o esboço. Selecione o recurso ou o esboço e altere o número em **Cotas do esboço** (ou **Cotas dirigentes**) no painel direito. Veja [Alterar medidas sem abrir o esboço](topic:change-sizes).

## Quando um recurso falha

Se uma alteração tornar um recurso impossível, o PartCraft constrói todo o resto e marca o problema:

- o recurso mostra **⚠ erro** no histórico, e a sua mensagem fica no topo do painel direito (passe o ponteiro sobre a linha para lê-la também);
- os recursos que dependem dele mostram **⚠ não construído**, com "Precisa de Extrude2, que está falhando.";
- o indicador da barra de status diz "1 recurso com falha".

Corrija a causa (ou desfaça), e a peça volta a ser construída. As mensagens comuns e o que fazer estão em [Solução de problemas](topic:troubleshooting).

## Suprimir um recurso

Suprimir desliga um recurso sem excluí-lo: útil para testar uma peça sem um furo ou um padrão.

1. Selecione o recurso.
2. Escolha {{ui:Suprimir}}. A linha dele mostra **desligado**. Os recursos que dependem dele também não são construídos.
3. Escolha {{ui:Reativar}} para ligá-lo novamente.

## Reverter

Reverter constrói a peça apenas até um ponto, para que você a veja como estava ou adicione um recurso anterior no histórico.

1. Selecione um recurso e escolha {{ui:Reverter até aqui}}. Esse recurso e todos os abaixo dele ficam acinzentados e não são construídos. Uma linha **Barra de rollback · avançar** marca o lugar.
2. Qualquer recurso que você adicionar agora entra **na barra**, antes dos acinzentados.
3. Clique em **Barra de rollback · avançar** para construir tudo novamente.

A posição de reversão é salva no arquivo.

## Reordenar recursos

1. Selecione o recurso.
2. Escolha {{ui:Mover para cima}} ou {{ui:Mover para baixo}}, ou, com a linha dele no histórico em foco, pressione {{key:Alt+Up}} ou {{key:Alt+Down}}.

Um recurso nunca pode subir acima de algo que ele usa. O botão fica acinzentado, e passar o ponteiro sobre ele (ou tentar a tecla) mostra o motivo, por exemplo "Extrude2 usa Sketch2, então Sketch2 precisa vir antes."

O que um recurso usa: o seu esboço; a face sobre a qual o esboço está; os recursos que um padrão ou espelhamento copia; uma linha de esboço ou uma revolução usada como direção ou eixo.

## Excluir um recurso

1. Selecione o recurso e escolha {{ui:Excluir}} no painel direito ou na barra de ferramentas, ou pressione {{key:Delete}}.
2. Se outros recursos o usarem, o PartCraft pergunta: "Extrude3, Hole1 usam Extrude1 e também serão excluídos." Escolha {{ui:Excluir tudo}} ou {{ui:Cancelar}}.

Excluir um recurso não exclui o seu esboço: o esboço reaparece na vista como um esboço não usado, pronto para outro recurso. Exclua o esboço separadamente se não precisar dele.

## Renomear

Selecione o recurso e digite um novo **Nome** na parte inferior do painel direito (até 60 caracteres). O nome da própria peça fica no painel direito quando nada está selecionado.

## Pastas

Um histórico longo é mais fácil de ler quando as etapas que pertencem juntas ficam em uma só pasta.

1. Clique em uma etapa, depois clique com Shift em outra para selecionar as etapas entre elas, ou clique com Ctrl (⌘-clique em um Mac) para adicionar ou remover etapas isoladas. Uma barra acima da lista mostra quantas estão selecionadas.
2. Escolha {{ui:Agrupar}}. Só é possível agrupar etapas que se seguem; se a seleção tiver um espaço, o botão fica desligado e a barra informa qual etapa está no meio. Uma etapa que já está em uma pasta não pode entrar em outra (pastas não se aninham).
3. Digite um nome e pressione {{key:Enter}}. Para renomear depois, clique duas vezes na pasta ou pressione {{key:F2}} sobre ela.

A linha da pasta tem uma seta que a recolhe, o número de etapas dentro dela, e botões para desligar ou ligar todas as etapas de dentro, para desagrupar (as etapas permanecem, a pasta some) e para excluir (as etapas também somem: o PartCraft pergunta antes). Se uma etapa interna tiver erro ou aviso, a linha da pasta mostra um sinalizador, então uma pasta recolhida nunca oculta uma falha. Recolher e expandir também funcionam com {{key:Left}} e {{key:Right}}.

Uma pasta altera apenas a aparência da lista. Ela nunca altera a ordem em que a peça é construída, e o volume e o modelo são os mesmos com a pasta aberta, recolhida ou removida. Para mover uma etapa para uma pasta, arraste-a sobre a pasta quando estiver bem ao lado dela; para tirar a primeira ou a última etapa, arraste-a para a própria pasta. Mover, excluir ou adicionar etapas perto de uma pasta mantém a pasta apenas com as etapas que ainda se seguem. Cada uma dessas ações é uma etapa de desfazer; recolher não é.

As pastas são salvas no arquivo da peça. Um PartCraft mais antigo abre a peça e mostra as etapas sem as pastas. Se as pastas de um arquivo não corresponderem às suas etapas, o PartCraft deixa de fora a pasta com defeito e informa isso ao abrir o arquivo.

## Localizar etapas

A caixa acima da lista localiza etapas pelo nome; ela também encontra os nomes das cotas no esboço de uma etapa. Ao lado dela, {{ui:Filtro}} restringe a lista:

- **Erros e avisos**: etapas que falharam ou têm aviso.
- **Suprimidas**: etapas desligadas.
- **Esboços**: somente esboços.
- **Usa um parâmetro**: etapas com uma medida ou equação que cita um parâmetro, ou cujo esboço o cita. Escolha um parâmetro na lista para ver somente as etapas que o usam.

Os filtros funcionam em conjunto e com o texto que você digita: uma etapa precisa atender a todos. Enquanto um filtro estiver ativo, a lista diz "n de m etapas", e uma pasta com algo correspondente dentro dela é mostrada aberta (o seu estado salvo não muda). Pressione {{key:Esc}} para limpar o texto e os filtros.

## Peças com centenas de recursos

Uma peça com centenas de recursos é testada com 750. O PartCraft mantém o sólido que tinha no meio do histórico, então uma alteração no fim do histórico reconstrói apenas os recursos posteriores; uma alteração perto do topo reconstrói tudo o que foi construído sobre ela, o que demora mais. Desfazer e refazer reconstroem apenas a partir de onde os dois estados diferem. Para trabalhar mais rápido em uma peça grande, reverta até o ponto em que você está trabalhando (veja Reverter acima) ou suprima o que você não precisa por enquanto. Vários cortes e saliências que não se tocam são aplicados juntos, então uma peça feita de muitos furos e saliências separados é construída mais rápido do que o número de recursos sugere.

Uma peça grande é reconstruída em segundo plano: o indicador na parte inferior diz **Reconstruindo…** com o progresso, e a vista, os painéis e os menus continuam funcionando enquanto isso. A peça na tela é a última construída até que a nova esteja pronta. Se você alterar algo de novo durante a reconstrução, o PartCraft constrói a versão mais recente e descarta a que estava em andamento. Uma peça pequena ainda é reconstruída imediatamente.

## Desfazer e refazer

- {{key:Mod+Z}} ou {{ui:Desfazer}} desfaz a última alteração: um recurso, uma configuração, uma edição de esboço, um arrasto. A barra de status diz qual, por exemplo "Desfeito: alterar cota."
- {{key:Mod+Y}}, {{key:Mod+Shift+Z}} ou {{ui:Refazer}} a refaz.
- O PartCraft mantém as últimas 200 etapas (uma peça tão grande que 200 cópias usariam muita memória mantém menos, nunca menos que as 20 mais recentes). As alterações na folha de desenho (um corte, um símbolo de GD&T movido) estão na mesma lista. Abrir um arquivo ou iniciar uma nova peça a limpa.

:::mac
No Mac, use ⇧⌘Z para refazer. No Safari, ⌘Y pode abrir o histórico do navegador.
:::

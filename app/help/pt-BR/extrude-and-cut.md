---
title: Extrudar uma saliência e cortar através dela
summary: Transforme um esboço em sólido com Extrudar, defina profundidades cega, de plano médio, até uma face ou em duas direções, uma conicidade ou um contorno do esboço, depois esboce em uma face e use Recortar para um bolsão ou uma ranhura passante.
keywords: deslocamento inicial, começar a partir da face, começar a uma distância, vários recursos a partir de um esboço, extrudar, saliência, saliência por extrusão, corte, corte por extrusão, bolsão, passante, cega, plano médio, inverter, profundidade, até face, até a próxima, até vértice, deslocamento da superfície, direção 2, duas direções, ângulo de saída ao extrudar, conicidade, contorno, região, contornos selecionados
from: cae1a47f
---

{{ui:Extrudar}} empurra o perfil fechado de um esboço para fora do seu plano para criar material. {{ui:Recortar}} faz o mesmo, mas remove material. Por baixo, os dois são o mesmo recurso; você pode alternar um para o outro depois.

## Extrudar uma saliência

1. Desenhe um perfil fechado e feche o esboço (veja [Desenhar o seu primeiro esboço](topic:sketch-basics)). Ele continua selecionado.
2. Escolha {{ui:Extrudar}}.

Aparece um sólido de 10 mm, "Extrude1" entra no histórico com o seu esboço recuado abaixo dele, e a barra de status diz "Extrude1 adicionado. Altere os seus números à direita."

**Qual esboço é usado:** o esboço que você acabou de fechar, ou o esboço selecionado no histórico. Sem nada selecionado, o PartCraft usa o esboço mais recente que nenhum recurso usa ainda. Se não houver nenhum: "Crie um esboço primeiro: escolha um plano, Esboço, desenhe um perfil fechado, Sair."

### Definir a profundidade e a direção

No painel direito:

| Configuração | Opções | Padrão |
|---|---|---|
| **Operação** | Saliência (adicionar material), Recorte (remover material), Interseção (manter a sobreposição), Novo corpo (ainda não implementado nesta versão: precisa de um kernel exato) | Saliência |
| **Fim** | Cega (uma profundidade), Plano médio (nos dois sentidos), Passante, Até face ou plano, Até a próxima face, Até vértice, Deslocamento da face | Cega |
| **Profundidade (mm)** | Qualquer medida acima de zero (mostrada para Cega e Plano médio) | 10 |
| **Inverter sentido** | Cresce para o outro lado do plano do esboço (não mostrado para Plano médio) | Desligado |
| **Início** | A partir do plano do esboço, Deslocamento a partir do plano do esboço, A partir de uma face ou plano (veja abaixo) | A partir do plano do esboço |

Digite um número e pressione {{key:Enter}} ou {{key:Tab}}: a peça é reconstruída na hora. **Plano médio** coloca metade da profundidade de cada lado do esboço.

### Onde começa

**Início** indica onde o recurso começa. O padrão, **A partir do plano do esboço**, começa no esboço. As outras duas opções permitem criar vários recursos a partir de um esboço sem desenhar planos de deslocamento extras:

- **Deslocamento a partir do plano do esboço**: digite **Deslocamento inicial (mm)**. Um número positivo move o início no sentido em que o recurso avança (uma saliência cresce para longe do plano do esboço, um corte entra no corpo); um negativo o move para trás. **Inverter sentido** inverte tanto o recurso quanto o sentido em que o deslocamento positivo avança.
- **A partir de uma face ou plano**: escolha uma face plana ({{ui:Selecionar uma face}}, depois clique nela) ou um plano de referência. Ele deve ser paralelo ao esboço. Se não for: "A face ou o plano de onde ele começa não é paralelo ao esboço." O início acompanha a face quando o modelo muda.

O perfil é o do esboço, apenas movido para o início. Todo o resto é medido a partir do início: uma profundidade **Cega**, o **Plano médio** (centrado no início), uma **Segunda direção**, **Passante**, e os fins de Até abaixo. Um fim que fique atrás do início falha com a mesma mensagem de "atrás" de antes, por exemplo uma face que o deslocamento já ultrapassou. Com **Até a próxima face**, as faces que o início já passou não são contadas. Uma Revolução tem as mesmas opções **A partir do plano do esboço** e **Deslocamento** (um deslocamento positivo segue a normal do esboço); ela não tem início em face. Ambos os kernels a constroem, com ou sem Exact Solids.

### Até uma face, à próxima face ou a um vértice

Estes fins funcionam em todas as versões, com ou sem o complemento Exact Solids:

- **Até face ou plano**: **Até** aceita uma face plana ({{ui:Selecionar uma face}}, depois clique nela) ou um plano de referência. Uma face paralela ao esboço dá uma profundidade exata; uma inclinada corta o fim na inclinação. Se a face estiver atrás do esboço: "… Tente Inverter sentido."
- **Até a próxima face**: para na primeira face plana do corpo que a extrusão encontra, à frente do esboço (a face sobre a qual o esboço está não conta). Se essa face for curva, a mensagem informa isso: use uma profundidade, ou Até face em uma face plana.
- **Até vértice**: para no nível de um vértice (clique perto da extremidade de uma aresta) ou de um recurso de ponto.
- **Deslocamento da face**: como Até face, parando um **Deslocamento (mm)** antes dela (medido perpendicularmente à face).

Esses fins funcionam para **Adicionar** e **Recortar**, e com **Inverter sentido**. Eles têm uma só direção, então uma segunda direção não combina com eles (o recurso informa isso), e uma conicidade não é construída com eles. Até uma face curva ainda não é construída: veja [O que ainda não está implementado](topic:not-built-yet).

### Duas direções, conicidade, um contorno

- **Segunda direção** (Cega): também extrude **Segunda profundidade (mm)** para o outro lado do esboço.
- **Conicidade (°)**: as laterais se inclinam para dentro conforme avançam (negativo: para fora), como um ângulo de saída; apenas uma direção. Ainda não construído nesta versão (precisa de um kernel exato): deixe em 0.
- **Regiões**: **Selecionar regiões**, depois clique dentro dos laços a extrudar; somente essas regiões são usadas (um círculo dentro de um quadrado: clique dentro do círculo para um cilindro, entre eles para uma chapa com furo). **Todas** volta a todos os laços.

Abaixo delas, **Cotas do esboço** lista as cotas dirigentes do esboço, para que você altere as medidas do perfil sem abrir o esboço.

:::note
**Passante é apenas para cortes.** Uma saliência definida como Passante falha com "Passante é para cortes. Use uma profundidade para uma saliência." Ao mudar um recurso de Recorte de volta para Saliência, Passante passa a Cega automaticamente.
:::

## Cortar um bolsão

1. Clique na face plana onde você quer cortar. Ela fica destacada, e o painel direito mostra **Face**.
2. Escolha {{ui:Esboço nesta face}} (ou {{ui:Esboço}} na barra de ferramentas).
3. Desenhe o contorno do bolsão, por exemplo um retângulo, e cote-o.
4. Escolha {{ui:Sair}}.
5. Escolha {{ui:Recortar}}. Ele começa como **Passante**: remove material através de toda a peça.
6. Para um bolsão, defina **Fim** como **Cega (uma profundidade)** e digite a **Profundidade (mm)**.

Um corte entra no material, afastando-se da face em que você esboçou. Se a barra de status disser "Não há nada para cortar desse lado do esboço. Tente o outro sentido.", marque **Inverter sentido**.

Um esboço no fundo do bolsão acompanha o fundo: altere a profundidade do bolsão e o esboço se move com ele.

## Puxar ou empurrar uma face inteira

Para fazer uma face se projetar mais ou afundar, você não precisa desenhar o seu contorno. Clique na face plana e, no painel direito:

- {{ui:Extrudar a partir dela}} puxa a face para fora: o PartCraft adiciona um esboço na face com o seu contorno (furos na face continuam furos) e uma Extrusão de 10 mm.
- {{ui:Cortar nela}} empurra a face para dentro: o mesmo esboço e um Corte até a metade da peça.

Os dois são uma só etapa: {{key:Mod+Z}} remove o esboço e o recurso juntos. O novo recurso fica selecionado, então digite um número logo e pressione {{key:Enter}} para a sua profundidade. O contorno é copiado como linhas e arcos fixos: ele não acompanha alterações posteriores da face. Se parte do contorno não puder ser copiada (uma curva de forma livre), o esboço abre com o que pôde ser copiado; termine-o, depois escolha {{ui:Sair}} e {{ui:Extrudar}} ou {{ui:Recortar}}.

## Perfis com ilhas

Um esboço pode conter vários laços fechados. Laços lado a lado viram saliências (ou cortes) separadas; um laço dentro de outro vira um furo passante na saliência. Por exemplo, um retângulo com dois círculos dentro é extrudado como uma chapa com dois furos.

Para usar apenas alguns laços, selecione-os com **Regiões** (acima); outro recurso pode usar os outros laços do mesmo esboço.

## Editar depois

- Clique em "Extrude1" no histórico para trazer de volta as suas configurações.
- Clique duas vezes no esboço (recuado abaixo dele) para abri-lo; feche-o para reconstruir.
- Veja [Alterar uma peça pelo seu histórico](topic:edit-history) para suprimir, reverter, reordenar e excluir.

## Mensagens comuns

| Mensagem | O que fazer |
|---|---|
| "O esboço não tem perfil fechado para extrudar." | O esboço não tem laço fechado de linhas sólidas. Feche as lacunas ou volte as linhas de construção com {{key:Q}} |
| "O perfil está aberto: uma extremidade em (x, y) não está unida a nada." | Abra o esboço e una essa extremidade à próxima linha |
| "Ainda não há nada para cortar." | Um corte precisa de um sólido para cortar. Crie uma saliência antes |
| "Não sobra nada da peça depois disto." | O corte removeu tudo. Verifique o tamanho e a direção dele |

Mais em [Solução de problemas](topic:troubleshooting).

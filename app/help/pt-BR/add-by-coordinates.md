---
title: Adicionar geometria de esboço digitando coordenadas
summary: Digite pontos exatos enquanto desenha, ou no painel do esboço: coordenadas absolutas, relativas e polares para linhas, arcos, círculos, elipses, cônicas e splines.
keywords: coordenadas relativas, coordenadas polares, arco digitado, @, coordenadas, entrada digitada, entrada pelo teclado, entrada numérica, posição exata, x y, coordenadas absolutas, acessibilidade, sem mouse
from: 1586a06c
---

Quando você souber os números, digitá-los é mais rápido do que clicar e cotar. **Adicionar por coordenadas** fica no painel da direita sempre que um esboço está aberto. Ele também permite montar um esboço sem nenhum ponteiro.

As coordenadas estão em milímetros, nos eixos do próprio esboço: x para a direita e y para cima, como você vê o esboço, com (0, 0) na origem (o círculo vermelho com uma cruz).

## Como digitar um ponto

| Você digita | Significa |
|---|---|
| `x, y` ou `#x, y` | Esse lugar, medido a partir da origem. Um espaço funciona tão bem quanto a vírgula |
| `@dx, dy` | Essa distância a partir do último ponto |
| `d<a` | Uma distância `d` da origem, em `a` graus, no sentido anti-horário a partir do eixo X |
| `@d<a` | O mesmo, a partir do último ponto |

O último ponto é aquele que você digitou ou clicou antes. No formulário, cada caixa conta a partir da caixa acima dela. Quando nada foi digitado ainda, é o fim da última linha ou do último arco.

## Digitar enquanto desenha

Com uma ferramenta de desenho escolhida, você pode digitar um ponto onde clicaria.

- Antes do primeiro ponto, digite um número, `-`, `@` ou `#`: uma caixa abre junto ao ponteiro. Digite o ponto e pressione {{key:Enter}}.
- Depois do primeiro ponto, um número abre a caixa de tamanho (comprimento, raio e assim por diante). Se você digitar uma vírgula ou `<` nela, ela é lida como um ponto. Digitar `@` sempre abre a caixa de ponto.
- Um ponto digitado exatamente sobre um ponto existente é unido a ele.

Por exemplo, com {{ui:Linha}}: digite `0,0`, depois `@30<0`, depois `@0,20`.

## Adicionar uma forma pelo painel

1. Abra um esboço (veja [Desenhe seu primeiro esboço](topic:sketch-basics)).
2. No painel da direita, role até **Adicionar por coordenadas**.
3. Escolha a forma em **Adicionar**.
4. Preencha as caixas:

| Forma | Caixas |
|---|---|
| Linha, Linha de centro | **De**, **Até** |
| Retângulo | **Canto**, **Canto oposto** |
| Círculo | **Centro**, **Raio** |
| Ponto | **Em** |
| Arco por três pontos | **Início**, **Passa por**, **Fim** |
| Arco de centro, início e varredura | **Centro**, **Início**, **Ângulo de varredura** (um ângulo negativo vai no sentido horário) |
| Arco de início, fim e raio | **Início**, **Fim**, **Raio** |
| Arco tangente | **Fim**: o arco sai do fim da última linha ou do último arco |
| Elipse | **Centro**, **Fim do eixo maior**, **Raio menor** |
| Cônica | **Início**, **Vértice**, **Fim**, **Rho** (vazio significa 0,5, uma parábola) |
| Spline | **Pontos**, separados por ponto e vírgula: `0,0; @10,5; @10<-30` |

5. Escolha {{ui:Adicionar}}, ou pressione {{key:Enter}} em qualquer caixa.

A forma aparece e a barra de status indica a partir de onde o próximo `@` conta. Cada adição é uma etapa de {{ui:Desfazer}}. Uma caixa que não pode ser lida é indicada na barra de status.

## Exemplo: contorno de uma placa com rasgo, digitado

1. Abra um esboço no **Plano frontal**.
2. **Adicionar**: Retângulo. **Canto**: `-50, -30`. **Canto oposto**: `50, 30`. {{key:Enter}}.
3. **Adicionar**: Círculo. **Centro**: `-30, 0`. **Raio**: `5`. {{key:Enter}}.
4. **Centro**: `30, 0`. **Raio**: `5`. {{key:Enter}}.
5. Escolha {{ui:Sair do esboço}}, depois {{ui:Extrudar}}: uma placa de 100 × 60 com dois furos de 10 mm.

## Geometria digitada fica posicionada, não presa

Coordenadas digitadas colocam a geometria no lugar certo, mas elas **não são relações**. As formas ficam azuis (subdefinidas) e podem se mover se você as arrastar ou mudar outra cota:

- um retângulo digitado vem com seus próprios cantos e relações horizontais e verticais, como um desenhado, mas nada o prende à origem;
- uma linha digitada não tem relação horizontal ou vertical, mesmo que você a tenha digitado nivelada;
- o centro de um círculo digitado fica livre.

Para deixar o esboço totalmente definido, adicione cotas e relações depois (veja [Definir totalmente um esboço com relações e cotas](topic:relations-dimensions)). Por exemplo, selecione um canto do retângulo e a origem e escolha {{ui:• Coincidente}}, ou cote os centros dos círculos a partir da origem.

:::note
Sem um ponteiro, você chega até aqui: vá para uma linha de plano no histórico com {{key:Tab}} e as teclas de seta, pressione {{key:Enter}} para selecioná-la, pressione {{key:S}} para criar um esboço, adicione formas aqui e alcance **Editar** ao lado de cada cota e {{ui:Sair do esboço}} com {{key:Tab}}. Selecionar geometria, e portanto adicionar relações ou novas cotas, ainda exige um clique ou toque nesta versão.
:::

## Limites

- Retângulos, círculos e lados digitados não são presos à origem. Adicione relações ou cotas para isso.
- Um fim digitado exatamente sobre um ponto existente é unido a ele (quando **Relações ao desenhar** está ativo nas Configurações). Os cantos de um retângulo não são.
- Ângulos estão em graus e comprimentos em milímetros. Somas como `10+5` não são lidas nestas caixas.

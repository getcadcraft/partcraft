---
title: Scripts e a linha de comando
summary: O formato de script do PartCraft (.pcscript), que escreve a peça inteira como texto legível, e a ferramenta de linha de comando partcraft, que constrói, altera, reverte e verifica peças sem a tela.
keywords: script, pcscript, texto, linha de comando, cli, terminal, lote, automatizar, verificar, lint, construir, exportar, controle de versão, diff, script paramétrico
from: 00a20ec0
---

Modelagem cuidadosa é mais uma questão de disciplina do que de botões. Uma peça escrita como texto pode ser lida, revisada, comparada linha por linha e reconstruída por um script. O PartCraft funciona nos dois sentidos: qualquer peça pode ser escrita como script, e um script constrói a peça.

## No aplicativo

Na aba {{ui:Parâmetros}}, em **Script**:

- {{ui:Salvar como script}} baixa a peça aberta como `<name>.pcscript`.
- {{ui:Abrir script}} constrói uma peça a partir de um arquivo `.pcscript`. Um erro é informado com o número da linha, e nada é substituído.

## O formato do script

```
pcscript 1
part "Bracket"
  resolution 64

param width = 120
  note Plate width
param thick = 8
param bolt = 8.5
param margin = bolt * 1.5

sketch Plate
  on top
  point a 0, 0
  point b 120, 0
  point c 120, 60
  point d 0, 60
  line bottom a b
  line right b c
  line top c d
  line left d a
  coincident a O
  horizontal bottom
  horizontal top
  vertical left
  vertical right
  distance bottom = width
  distance left 60

extrude Base
  sketch Plate
  depth = thick

sketch HoleCentres
  on face Base end
  point h1 12, 12
  hdistance O h1 = margin
  vdistance O h1 = margin

hole Bolts
  sketch HoleCentres
  d = bolt
  through
```

As regras:

- Uma linha na margem esquerda inicia uma instrução: `pcscript`, `part`, `param`, um tipo de recurso (`sketch`, `extrude`, `revolve`, `hole`, `lpattern`, `cpattern`, `mirror`, `fillet`, `chamfer`, `shell`, `import` e os tipos mais novos), seguido do seu nome, ou `rollback <feature>`.
- Linhas indentadas são as configurações da instrução acima. Uma configuração sozinha (`through`, `reverse`, `suppressed`) significa sim.
- Uma configuração numérica é um número, ou `=` e uma expressão, o que cria uma equação: `depth = thick`.
- Em um esboço: `on` nomeia o plano (`front`, `top`, `right`, `face Base end`, `face Revolve1 side l3`); a geometria é `point <name> x, y`, `line <name> <point> <point>`, `circle <name> <centre> <radius>`, `arc <name> <centre> <start> <end>` (sentido anti-horário) ou `spline <name> fit|control <points>`; as relações são o seu tipo e os nomes que unem (`O` é a origem); uma cota termina com o seu valor ou `= expressão`.
- Configurações opcionais de uma linha de geometria ou relação vão entre colchetes no fim, separadas por `;`: `[construction]`, `[side -1; label 5, 3]`.
- `expect` declara o que a peça construída deve atender, na margem esquerda, após os recursos: `expect size x <= 120`, `expect volume between 39000, 41000`, `expect wall >= 1.2`, `expect bodies = 1`. As medições são `volume` (mm³), `area` (mm²), `size x`, `size y`, `size z` e `wall` (mm), `mass` (g, precisa de um material) e `bodies`. As comparações são `<`, `<=`, `>`, `>=`, `=` (acrescente `within 0.5` para permitir uma diferença) e `between a, b`. O lado direito é um número ou uma expressão dos parâmetros: `expect size x <= width + 20`. Um `note` indentado diz por que. Uma medição desconhecida é um erro com o seu número de linha. Veja [Controlar uma peça com parâmetros](topic:parameters).
- `#` inicia um comentário (no início de uma linha ou após um espaço). Nomes com espaços vão entre "aspas duplas".
- Os ids dos recursos contam a partir de f1, na ordem escrita. Referências de aresta e de face os usam, por exemplo `edge f2.side:l3 f2.end [at 50, 0, 10]`.
- Configurações que o formato não tem palavras para expressar são escritas como `json` e um valor; são lidas de volta como estão.

Salvo pelo aplicativo, o script inclui todas as configurações, então abre como a mesma peça. Um sólido STEP importado é escrito dentro do script pelo aplicativo, e como um arquivo `.step` separado, nomeado por `step-file`, pela linha de comando.

## A ferramenta de linha de comando

A ferramenta roda em um computador com Node.js 24, a partir de uma cópia do código-fonte do CadCraft: `node tools/partcraft-cli/partcraft.mjs <command>`. É uma ferramenta para desenvolvedores e usa os mesmos módulos do aplicativo. As peças são arquivos `.partcraft.json` ou scripts `.pcscript`.

| Comando | O que faz |
|---|---|
| `info <part>` | Recursos, parâmetros, barra de reversão, o volume e o tamanho do sólido construído, e cada linha `expect`, atendida ou não |
| `params <part>` | Cada parâmetro e equação com o seu valor |
| `set <part> width=150 Base.depth==thick` | Direto: altera parâmetros, vincula números (`==` ou uma expressão), define números simples |
| `drive <part> Base.depth=12` | Inverso: resolve o parâmetro por trás de um número controlado (`--prefer width` escolhe um) |
| `build <part> --out x.step` | Grava `.step`, `.stl`, `.3mf`, `.json`, `.pcscript` ou uma macro (`.swb`) |
| `build <part> --table sizes.csv --out-dir sizes` | Um arquivo por linha da tabela de projeto |
| `variants <part> --out-dir d` ou `--zip f.zip` | Cada configuração como STEP, IFC, DWG e uma prévia, uma tabela de variantes e um item da biblioteca (`--only "A,B"`, `--formats step,ifc,dwg,preview`, `--no-item`); veja [Criar um pacote de variantes](topic:variant-pack) |
| `script <in.pcscript> -o part.json` | Script para peça |
| `to-script <part> -o part.pcscript` | Peça para script |
| `rollback <part> [<feature>]`, `forward <part> [--end]` | Move a barra de reversão no arquivo |
| `check <part> [--strict]` | A verificação de disciplina (abaixo), incluindo as linhas `expect` da peça |

`build` também aceita `--set name=value` (só para esta construção) e `--upto <feature>`. Todo comando aceita `--json`. Códigos de saída: 0 tudo certo, 1 um problema foi encontrado, 2 o comando foi digitado errado. Um script nunca é reescrito no lugar: use `-o` para salvar uma cópia alterada.

## A verificação

`check` informa o que torna uma peça difícil de alterar depois:

| Achado | Conta como |
|---|---|
| Um esboço superdefinido (relações conflitantes ou repetidas) | erro |
| Um recurso que não constrói | erro |
| Um parâmetro ou equação com erro, ou parâmetros que se usam mutuamente | erro |
| Uma linha `expect` que a peça construída não atende, com o valor medido (uma medição que não pode ser feita, como massa sem material, não é um achado) | erro |
| Um esboço subdefinido, com os seus graus de liberdade | aviso |
| Números digitados diretamente em recursos e cotas que nenhum parâmetro controla | aviso |
| Um parâmetro que ninguém usa | aviso |
| Um recurso suprimido; a barra de reversão não está no fim | aviso |

`--strict` transforma cada aviso em erro, então um script de construção pode recusar uma peça que não está totalmente controlada.

:::note
A saída da macro `.swb` é para o modelador de peças que a maioria das oficinas usa: executada dentro desse programa, ela constrói a peça lá. Ela não foi executada nesse programa aqui (não está disponível em nossos servidores), então considere-a não testada.
:::

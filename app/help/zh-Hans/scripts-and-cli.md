---
title: 脚本与命令行
summary: PartCraft 脚本格式（.pcscript）可将整个零件写成可读的文本，以及 partcraft 命令行工具，可在没有屏幕的情况下构建、修改、回滚和检查零件。
keywords: 脚本, pcscript, 文本, 命令行, cli, 终端, 批处理, 自动化, 检查, 检查器, 构建, 导出, 版本控制, 差异, 参数化脚本
---

谨慎建模更多是依靠纪律，而非依靠按钮。以文本形式编写的零件可以被阅读、审查、逐行比较，并由脚本重新构建。PartCraft 双向支持：任何零件都可以写成脚本，脚本也可以构建零件。

## 在应用中

在 {{ui:Parameters}} 选项卡下的**脚本**中：

- {{ui:Save as script}} 会将打开的零件下载为 `<名称>.pcscript`。
- {{ui:Open script}} 会从 `.pcscript` 文件构建零件。错误会附带其行号报告，且不会替换任何内容。

## 脚本格式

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

规则：

- 位于左边缘的行开始一条语句：`pcscript`、`part`、`param`、特征类型（`sketch`、`extrude`、`revolve`、`hole`、`lpattern`、`cpattern`、`mirror`、`fillet`、`chamfer`、`shell`、`import` 以及较新的类型），后面跟其名称；或 `rollback <特征>`。
- 缩进的行是上方语句的设置。单独的设置（`through`、`reverse`、`suppressed`）表示“是”。
- 数字设置可以是一个数字，或 `=` 加表达式，此时它成为方程：`depth = thick`。
- 在草图中：`on` 指定平面（`front`、`top`、`right`、`face Base end`、`face Revolve1 side l3`）；几何为 `point <名称> x, y`、`line <名称> <点> <点>`、`circle <名称> <圆心> <半径>`、`arc <名称> <圆心> <起点> <终点>`（逆时针）或 `spline <名称> fit|control <点>`；约束为其类型加上它所连接的名称（`O` 为原点）；尺寸以其数值或 `= 表达式` 结束。
- 几何或约束行的可选设置放在行尾的方括号中，以 `;` 分隔：`[construction]`、`[side -1; label 5, 3]`。
- `expect` 说明已构建的零件必须满足的条件，位于特征之后的左边缘：`expect size x <= 120`、`expect volume between 39000, 41000`、`expect wall >= 1.2`、`expect bodies = 1`。测量项包括 `volume`（mm³）、`area`（mm²）、`size x`、`size y`、`size z` 和 `wall`（mm）、`mass`（g，需要材料）以及 `bodies`。比较符为 `<`、`<=`、`>`、`>=`、`=`（加上 `within 0.5` 可允许误差）以及 `between a, b`。右侧为一个数字或参数的表达式：`expect size x <= width + 20`。缩进的 `note` 说明原因。未知的测量项是一个带有行号的错误。见[用参数驱动零件](topic:parameters)。
- `#` 开始注释（位于行首或空格之后）。包含空格的名称放入“双引号”中。
- 特征 id 按书写顺序从 f1 开始计数。边和面的引用会使用它们，例如 `edge f2.side:l3 f2.end [at 50, 0, 10]`。
- 格式中没有对应词语的设置写作 `json` 加一个值；读回时将按原样保留。

从应用中保存时，脚本包含每个设置，因此它打开后与原零件相同。从应用中写入脚本时，导入的 STEP 实体会被写在脚本内；而从命令行写入时，则会作为一个单独的 `.step` 文件，由 `step-file` 指定名称。

## 命令行工具

该工具在安装了 Node.js 24 的计算机上运行，使用 CadCraft 源代码的一个副本：`node tools/partcraft-cli/partcraft.mjs <命令>`。它是开发者工具，使用与应用相同的模块。零件为 `.partcraft.json` 文件或 `.pcscript` 脚本。

| 命令 | 作用 |
|---|---|
| `info <零件>` | 特征、参数、回滚栏、已构建实体的体积和尺寸，以及每条 `expect` 行是否满足 |
| `params <零件>` | 每个参数和方程及其值 |
| `set <零件> width=150 Base.depth==thick` | 正向：更改参数、关联数字（`==` 或表达式）、设置普通数字 |
| `drive <零件> Base.depth=12` | 反向：求解驱动某个数字背后的参数（`--prefer width` 选择其中一个） |
| `build <零件> --out x.step` | 写出 `.step`、`.stl`、`.3mf`、`.json`、`.pcscript` 或宏（`.swb`） |
| `build <零件> --table sizes.csv --out-dir sizes` | 为设计表的每一行生成一个文件 |
| `variants <零件> --out-dir d` 或 `--zip f.zip` | 每个配置都以 STEP、IFC、DWG 和预览图输出，并生成变体表和库项目（`--only "A,B"`、`--formats step,ifc,dwg,preview`、`--no-item`）；见[制作变体包](topic:variant-pack) |
| `script <输入.pcscript> -o part.json` | 脚本转为零件 |
| `to-script <零件> -o part.pcscript` | 零件转为脚本 |
| `rollback <零件> [<特征>]`、`forward <零件> [--end]` | 在文件中移动回滚栏 |
| `check <零件> [--strict]` | 纪律检查（见下文），包括零件的 `expect` 行 |

`build` 还接受 `--set 名称=值`（仅用于本次构建）和 `--upto <特征>`。每个命令都接受 `--json`。退出代码：0 正常，1 发现问题，2 命令输入错误。脚本永远不会被原地改写：如需保存修改后的副本，请使用 `-o`。

## 检查

`check` 报告哪些内容会使零件日后难以更改：

| 发现的问题 | 计为 |
|---|---|
| 过定义的草图（相互冲突或重复的约束） | 错误 |
| 无法构建的特征 | 错误 |
| 带有错误的参数或方程，或相互引用的参数 | 错误 |
| 已构建的零件未满足的 `expect` 行，附带测得的值（无法测量的情况，例如没有材料时的质量，不计为问题） | 错误 |
| 欠定义的草图，附其自由度 | 警告 |
| 直接输入到特征和尺寸中、没有参数驱动的数字 | 警告 |
| 没有任何内容使用的参数 | 警告 |
| 被压缩的特征；回滚栏不在末端 | 警告 |

`--strict` 会将每个警告都视为错误，因此构建脚本可以拒绝未被完全驱动的零件。

:::note
`.swb` 宏输出面向大多数车间使用的零件建模软件：在该程序中运行时，它会在那里构建零件。它在本处未在该程序中运行（我们的服务器上没有该程序），因此请将其视为未经测试。
:::

---
title: 与 AI 助手一起使用 PartCraft
summary: 让你自己的 AI 助手或脚本处理打开的零件：读取其特征、参数和质量，更改参数并重新构建，运行脚本，导出并保存。默认关闭，直到你将其开启。
keywords: ai, 助手, 代理, mcp, 模型上下文协议, 脚本, 自动化, 参数, 质量属性, stl, step, 3mf, 权限, 断开, 活动, 文件夹
---

## 学习内容

如何让 AI 助手（或你自己编写的脚本）查看打开的零件、更改其参数、运行脚本并导出它，以及如何决定它可以操作哪些内容。

PartCraft **没有自带的 AI**，也不会向任何地方发送任何内容。你需自行提供助手：任何支持模型上下文协议（MCP）的程序。PartCraft 只为其提供工具，由你选择开放哪些工具。

## 开启

1. 打开 {{ui:Settings}}（应用栏中的齿轮，或 {{key:Mod+,}}），然后转到 {{ui:PartCraft}} 选项卡。
2. 在 {{ui:Assistants}} 下，勾选**允许 AI 助手和脚本使用 PartCraft**。在此之前它是关闭的。
3. 选择它可以执行的操作。**读取**默认已勾选；只在需要时勾选其他项。
4. 若要让它导出并保存到某个文件夹，请在**允许使用的文件夹**下选择 {{ui:Add a folder…}}，并在 Studio 的对话框中选择该文件夹。

助手通过你计算机上的 **CadCraft Studio** 连接：Studio 会显示地址和令牌，供你粘贴到助手中。浏览器标签页无法为助手打开连接。

## 助手可以请求的内容

| 工具 | 权限 | 作用 |
|---|---|---|
| `part_describe`、`features_list` | 读取 | 按顺序排列的特征，以及哪些已构建、哪些失败，材料，实体的体积和尺寸 |
| `params_list` | 读取 | 参数以及每个可由方程驱动的数字，附其值 |
| `mass_properties` | 读取 | 体积、面积、质心、绕其的惯性；零件有材料时还包括质量 |
| `param_set` | 编辑 | 设置参数或特征的数字并重新构建。一步，可撤销 |
| `feature_get`、`feature_kinds`、`sketches_list`、`sketch_get`、`configs_list`、`bodies_list`、`faces_list`、`edges_list`、`part_rebuild` | 读取 | 一个完整的特征、特征的种类、草图以及某个草图的几何、尺寸和约束、配置、带体积和包围盒的独立实体、可选择的面和边（每个都带有句柄），以及报告每个特征状态的重建。`features_list` 也可返回每个特征的输入 |
| `sketch_add`、`sketch_edit`、`feature_add`、`feature_edit` | 编辑 | 添加草图（直线、矩形、圆、圆弧、尺寸和约束）、添加历史记录中任何类型的特征并提供其面板所需的输入、更改草图或特征的输入。若某个更改导致特征失败，则会撤销该更改并返回原因，除非 `allow_failure` 为 true。每个都是一步撤销 |
| `feature_rename`、`feature_suppress`、`feature_move`、`feature_delete`、`history_rollback` | 编辑 | 重命名、关闭或开启、重新排序（若某项会排在其所需内容之前，则拒绝并给出原因）、删除（若其他特征需要它则拒绝，除非 `cascade` 为 true），以及移动回滚栏。每个都是一步撤销 |
| `param_add`、`param_rename`、`param_delete`、`param_link`、`config_save`、`config_switch`、`config_delete` | 编辑 | 添加、重命名和删除参数（使用中的参数不会被删除），用方程驱动数字，以及添加、切换和删除配置。每个都是一步撤销 |
| `script_run` | 编辑 | 以脚本工作区的方式运行 CraftScript、Lua 或 Python 脚本：隔离运行，不访问文件和网络。零件不会改变 |
| `part_export` | 导出 | STL、3MF、STEP 或 OpenUSD（.usdz、.usda、.usdc），与 {{ui:File}} › {{ui:Export}} 的写出方式相同 |
| `link_push` | 编辑 | 更新从其他程序链接的模型（见[保持 .3dm 模型实时](topic:live-3dm-link)） |
| `link_status` | 读取 | 说明链接的模型是否仍然存在，以及上次更新的时间 |
| `part_save` | 保存 | PartCraft 自己的 {{ui:Save}} |
| `illustrate_export` | 导出 | 来自 {{ui:Illustrate}} 工作区的手册，导出为 PDF 或 SVG 线条图，或导出为交互式三维文件，或将其说明导出为 PDF 或网页，与工作区的 {{ui:Export}} 和 {{ui:Instructions}} 菜单的写出方式相同（[手册](topic:illustrate)） |

面和边以历史记录保存它们的方式命名。`faces_list` 和 `edges_list` 为每个面和边提供一个句柄，例如 `F3` 或 `E7`，以及一个 `ref`（名称加一个点）。句柄是当前构建中的位置，在下一次更改之前有效；而 `ref` 则是圆角、倒角、抽壳或草图所保留的内容，重建后会通过其名称和最近的点重新找到它。它在更改尺寸或参数后仍然有效。删除产生该名称的特征或草图直线，或删除该面的更改，都会使其失效。

:::note
本构建使用网格内核：体积由三角面计算（略小于真实的曲面实体），STEP 则以面片方式写出，使用三角形而非精确曲面。
:::

## 你始终掌控

- **每次更改都是一步撤销**，并为助手加上标签，例如“助手：将 l 设为 45”。按 {{key:Mod+Z}} 即可撤销。
- **你知道何时已连接。**应用栏中的一个按钮会在助手连接时显示其名称。点击它可查看其可执行的操作，或**断开**连接。
- **活动。** {{ui:Settings}} › {{ui:PartCraft}} › {{ui:Assistants}} › {{ui:Activity}} 列出每次调用；{{ui:Save the log}} 会保存一份副本。
- **文件夹。**它只会在你添加的文件夹中读取和写入文件；{{ui:Remove}} 会立即收回某个文件夹。

## 不打开 PartCraft 也可使用

CadCraft 的助手文件服务器（`npx @getcadcraft/mcp`）以及 `cadcraft` 命令行工具，会使用 PartCraft 自身的代码和网格内核打开 `.partcraft.json` 零件，无需窗口：提供相同的读取工具、设置参数、CraftScript 脚本、导出（也包括 OpenUSD）以及保存。`cadcraft convert bracket.partcraft.json bracket.stl` 会从命令行构建零件并将其写出。手册（`.partcraft-manual.json`）也可在那里导出：使用 `illustrate_export`，或 `cadcraft convert linkage.partcraft-manual.json linkage.pdf`（加上 `--instructions` 可导出说明）。

## 在没有显示器的服务器上

Studio 可在没有屏幕的 Linux 计算机上运行：`cadcraft-studio --headless --root ~/parts --allow read,edit,save,export`。无需打开设置，也无需选择文件夹：应用会自动开启。你的助手会用 `studio_apps_open` 打开 PartCraft，通过零件生成器（`design_make`：由载荷和臂构成的支架，或轴）制作零件，读取它（`part_describe`、`mass_properties`），并用 `part_export` 将 STEP、STL 或 3MF 写入 `--root` 文件夹。它只能访问该文件夹，并且只能执行 `--allow` 所列的操作。完整步骤、命令行以及助手如何连接，请参见 Studio 的帮助：**在没有显示器的服务器上运行 Studio**（在 Studio 的主窗口中按 {{key:F1}}）。

## 如果出现问题

- **“需要编辑权限”：**在 {{ui:Assistants}} 下勾选**编辑**，然后再次请求。
- **“由方程驱动”：**该数字跟随某个参数；请让助手改为设置该参数。
- **其更改有误：**按 {{key:Mod+Z}}。

## 从它能做什么开始，以及长时间任务

在开始之前，通过 Studio 连接的助手可以请求一个概览：哪些应用已打开并接受助手，你在每个应用中允许了哪些操作，每个应用的工具可以读取、更改、保存或导出什么（每项一行），哪些只进行检查，应用所使用的单位，随之而来的现成工作流，以及哪些工具可以配合使用（例如：先用预览尝试更改，然后运行检查）。它根据应用和你允许的附加组件当前提供的内容生成，因此它永远不会过时。

当该列表发生变化时，助手也会得到通知。当你打开某个应用、开启或关闭助手、更改允许的操作，或允许或收回某个附加组件的工具时，使用 Studio 连接命令连接的助手会在几秒内收到通知，并自行请求新列表。通过地址和令牌连接的助手会在下一次请求时看到该变化。

长时间的任务会说明其进度，并且可以停止。当助手放弃等待某个长时间调用时，Studio 也会停止等待，并通知应用停止。已经在进行中的更改会被完成，绝不会留下一半的状态，因此它仍是你可以撤销的一步。进度说明会送达运行命令行服务器的助手；通过 Studio 则暂时不会送达。

## 另请参见

- [AI 助手的配方](common:assistants-recipes)：工作示例，每个示例都附带其调用的工具。

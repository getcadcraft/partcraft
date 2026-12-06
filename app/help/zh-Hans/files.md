---
title: 文件：打开、保存和导出
summary: PartCraft 可打开和保存的零件及装配体文件、每种导出格式及其保留的内容、文件的存放位置，以及离线使用或在不同浏览器之间的变化。
keywords: 打开, 保存, 导出, 下载, 文件, partcraft.json, 装配体文件, stl, 3mf, step, dxf, pdf, 文件在哪里, 离线, 另存为
---

PartCraft 处理你计算机上的文件。它从不上传零件，也不涉及任何账户或云存储。云保存暂不可用。

## PartCraft 可打开的文件

| 文件 | 扩展名 | 方式 |
|---|---|---|
| PartCraft 零件 | `.partcraft.json` | {{ui:Open}}、{{key:Mod+O}}，或将其拖放到三维视图上 |
| PartCraft 装配体 | `.partcraft-asm.json` | 相同：PartCraft 会识别其类型 |
| STEP 实体 | `.step`、`.stp` | 以三角面读取的实体：[打开 STEP 文件并在其上构建](topic:import-step) |

STL、OBJ 和 3MF 网格也可作为实体打开（[打开 STL、OBJ 或 3MF](topic:open-meshes)），`.3dm` 文件同样如此（[打开 .3dm 模型](topic:open-3dm-files)）。FreeCAD `.FCStd` 文件会作为新零件打开，包含其实体和草图，并在匹配的情况下保留特征历史记录（[打开 FreeCAD 文件](topic:open-fcstd-files)）。`.sc` 和 `.solidcraft` 设计文件会从其中保存的实体打开，作为装配体或一个零件（[打开 .sc 设计文件](topic:open-sc-files)）。DXF 作为草图打开（[将 DXF 图纸作为草图打开](topic:open-dxf-sketch)）。`.sldprt` 零件和 `.sldasm` 装配体作为由三角面组成的实体打开（[打开 .sldprt 和 .sldasm 文件](topic:open-solidworks-files)）。IGES、OpenUSD、Fusion、Inventor、CATIA、NX、Creo、ACIS、Alibre、IronCAD 以及其他一些程序的零件文件，会通过转换引擎作为实体打开（[打开 IGES、Inventor、Fusion、CATIA 和其他 CAD 文件](topic:open-other-cad-files)）。其他文件无法打开（见[尚未实现的功能](topic:not-built-yet)）。

打开时的规则：

- 零件或装配体文件名必须以 `.json` 结尾，且文件必须小于 50 MB。
- 文件会在显示任何内容之前接受检查。损坏或被编辑过的文件会被拒绝，并附上简明的原因，例如“这不是 PartCraft 文件。”
- 较新版本的 PartCraft 保存的文件会被拒绝：“此文件由较新版本的 PartCraft 保存（文件版本 3）；本版本可读取版本 2。”较旧的文件可以打开。
- 如果屏幕上的零件有未保存的更改，PartCraft 会先询问：{{ui:Cancel}}、{{ui:Discard changes}} 或 {{ui:Save first}}。

## 保存

{{ui:File}} 组中的 {{ui:Close}} 会关闭当前打开的零件，并留下一个新的空零件；若有未保存的更改，则会先询问。

{{ui:Save}} 或 {{key:Mod+S}} 会保存屏幕上的内容：

- 对于零件：`<零件名称>.partcraft.json`，包含完整历史记录（草图、约束、尺寸、特征、回滚位置）、图纸的剖面、局部视图和 GD&T 注释，以及较早版本中导入的任何 STEP 实体的完整文本。本版本无法构建的特征会原样保存。实体本身不会被存储；PartCraft 会在打开文件时根据历史记录重新构建它。
- 在装配体中：`<装配体名称>.partcraft-asm.json`，其中**包含每个零件**。一个文件即包含整个装配体，因此你可以单独发送它。

保存是一次**下载**。你的浏览器会将文件放入其下载文件夹，或者如果你将其设置为询问，则会询问保存位置。再次保存会生成一次新的下载；浏览器可能将其命名为 `Part1 (1).partcraft.json`，而不是替换旧文件。可按你的需要在 {{pick:mac=Finder|windows=File Explorer|linux=文件管理器}} 中重命名或移动文件。

零件名称中除字母、数字、空格、`_`、`.` 和 `-` 以外的字符，在文件名中会变为 `_`。

:::tip
大多数浏览器都有设置，可在每次下载时询问保存位置。如果你希望每次都能选择“另存为”，请开启它：在 Chrome 和 Edge 中位于设置中的“下载”；在 Firefox 中位于“常规”、“文件和应用程序”；在 Safari 中位于“通用”、“文件下载位置”。
:::

有关下载去向以及如何安全保管文件的更多信息：[文件存放位置](common:your-files)。

## 导出

{{ui:Export}} 菜单会写出其他格式。每项都是一次下载，并以零件命名。

| 菜单项 | 文件 | 内容 |
|---|---|---|
| {{ui:STL, for 3D printing}} | `<名称>.stl` | 实体三角面的二进制 STL，单位为毫米，**Z 向上** |
| {{ui:3MF, for 3D printing}} | `<名称>.3mf` | 3MF，实体为一个对象，单位为毫米，**Z 向上** |
| {{ui:STEP AP242 (exact solid)}} | `<名称>.step` | 一个精确实体，单位为毫米，Z 向上：圆形面为真实的圆柱、圆锥、球和环面。用于其他 CAD 和 CAM 程序的 STEP |
| {{ui:STEP AP214 (exact solid)}} | `<名称>.step` | 同一精确实体，采用较早的 AP214 模式 |
| {{ui:STEP (faceted, mesh kernel)}} | `<名称>.step` | 由网格中的平面组成的实体：**圆形曲面为许多小平面面片**。单位为毫米，采用 PartCraft 自身的坐标轴（Y 向上）。供拒绝精确文件的程序使用 |
| {{ui:DXF of the sketch or flat face}} | `<名称> - <草图>.dxf` 或 `<名称> - face.dxf` | DXF R12。草图：其自身坐标中的线、圆弧、圆和点，位于图层 PROFILE、CONSTRUCTION 和 POINTS 上。所选的平面面：其轮廓为闭合多段线（圆形边为其面片） |
| {{ui:Drawing (PDF): views, section, detail, GD&T}} | `<名称> - drawing.pdf` | A3 图纸：三视图、等轴测图、剖面和局部视图（若已设置）、总尺寸、GD&T 符号、标题栏 |

:::note
{{ui:STEP AP242 (exact solid)}} 会将孔、凸台、圆角、圆锥、球和环面以其真实曲面写出，因此其他程序可将孔选为圆柱体；**曲线**设置不会改变它。样条侧面、建模螺纹和导入的网格没有精确曲面，会在同一实体中保持为平面面片；状态栏会说明有多少个。{{ui:STEP (faceted, mesh kernel)}} 会将每个圆形面写为面片。
:::

- 导出的是屏幕上的零件。在装配体中导出功能已关闭；目前尚无装配体导出。
- STL、3MF、面片 STEP 和面 DXF 始终由面片组成。**曲线**设置（右侧面板中未选择任何内容时）决定其精细程度，范围为每整圈 32 至 256 个面片。导出 STL 或 3MF 之前，请选择“精细”或“非常精细”，以获得平滑的打印效果。
- PDF 图纸使用阅读器内置的 Helvetica 字体。无法显示的字符会被打印为“?”。

分步操作：[导出用于打印、STEP 和 DXF](topic:export-files) 以及[制作图纸](topic:drawing-pdf)。

## 未保存的工作

- PartCraft 会在每次更改后不久，在此浏览器中保留打开的零件或装配体的恢复副本，因此崩溃或关闭标签页不会丢失内容：下次打开 PartCraft 时，它会询问“恢复未保存的内容？”。这不是保存：请保存到文件以保留你的工作。参见[恢复未保存的工作](common:recover)。
- 如果你在有未保存更改时尝试关闭标签页或重新加载，浏览器会询问“离开此网站？”。这是浏览器自己的对话框；PartCraft 无法更改其措辞。
- {{ui:New}}、{{ui:Open}} 以及关闭装配体，会在丢弃未保存的更改之前先询问。

## 在线与离线

所有操作都在你的计算机上完成：网格内核（一个 WebAssembly 程序）随应用一同下载，并在本地构建几何体，文件则从你的磁盘读取和写入。零件数据不会通过网络传输。参见[网格内核](topic:solid-kernels)。

若要完全无连接地工作，请在联网时为离线使用保存 PartCraft：在应用栏中选择 {{ui:Save for offline}}，并等待其计数（“正在保存 40 / 212”），直到显示为**离线就绪**。保存的副本包括 3D 库和网格内核，因此之后建模、保存、所有导出以及图纸都能离线工作。如果显示**无法保存**，请在联网时点击它以重试；**无法离线使用**表示此浏览器窗口无法保留副本（隐身窗口和某些受管理的计算机）。副本保存后，点击**离线就绪**会提供 {{ui:Save again (get the newest version)}} 和 {{ui:Remove the offline copy}}。详情：[离线工作](common:offline)。

:::online
你处于在线状态。即使未为离线使用保存，只要 PartCraft 已加载完毕且状态栏的标签显示“网格内核”，连接中断后你仍可继续工作。只是在恢复联网之前请不要重新加载页面。
:::

:::offline
你处于离线状态。如果 PartCraft 已经打开，请继续工作；保存和导出仍然可用。如果应用栏显示**离线就绪**，PartCraft 也可在无连接的情况下从头打开；否则请不要重新加载此标签页。
:::

## 不同浏览器之间的差异

- **下载。** 每个浏览器都有自己的下载文件夹以及询问方式。如果浏览器询问此网站是否可以下载文件，请允许，否则保存和导出将无法工作。
- 将文件**拖放**到视图上在 Chrome、Edge、Firefox 和 Safari 中均可使用。
- **来自手机或平板电脑的文件。** 在 iPhone 和 iPad 上，“打开”会显示“文件”应用；保存的文件会进入“文件”中的“下载”。在 Android 上，它们会进入“下载”文件夹。

在不同浏览器或操作系统之间，文件内容没有任何差异。

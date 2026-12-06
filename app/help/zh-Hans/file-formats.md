---
title: 文件格式
summary: PartCraft 读取和写入的每个文件，包括扩展名、单位、坐标轴，以及每种格式保留或丢失的内容。
keywords: 格式, 文件类型, 扩展名, usd, usdz, 3dm, ifc, bim, partcraft.json, partcraft-asm.json, stl, 3mf, obj, 网格, step, stp, brep, opencascade, ap242, dxf, r12, pdf, gltf, obj, iges, 单位, z 向上
---

| 格式 | 扩展名 | 打开 | 保存或导出 | 单位 | 向上轴 | 保留内容 |
|---|---|---|---|---|---|---|
| PartCraft 零件 | `.partcraft.json` | 是 | {{ui:Save}} | mm | Y | 完整历史记录：草图、约束、尺寸、特征、压缩、回滚、曲线设置、图纸设置和 GD&T，以及较早版本中导入的 STEP 文本 |
| PartCraft 装配体 | `.partcraft-asm.json` | 是 | 在装配体中使用 {{ui:Save}} | mm | Y | 每个零件（嵌入其中）、副本及其位置、连接件 |
| STL（二进制或文本） | `.stl` | 是，作为实体：[打开 STL、OBJ 或 3MF](topic:open-meshes) | {{ui:STL, for 3D printing}} | mm（打开时询问） | Z | 仅实体的三角面 |
| 3MF | `.3mf` | 是，作为实体 | {{ui:3MF, for 3D printing}} | mm（文件中已注明） | Z | 作为一个网格对象的实体 |
| FBX | `.fbx` | 否 | {{ui:FBX, with materials and names}} | mm（文件中已注明） | Y | 名称、法线、一种材质，以及（在装配体中）零件的放置位置 |
| OBJ | `.obj` | 是，作为实体（仅面） | 否 | 打开时询问 | Z 或 Y | |
| STEP（AP203、AP214、AP242） | `.step`、`.stp` | 是，作为以三角面读取的实体（曲面绘制为面片；文件中的平面、圆柱、圆锥、球和环面得以保留，以便精确导出）：[打开 STEP 文件](topic:import-step) | | mm（来自文件的单位） | Z，或如你指定则为 Y | 实体和曲面实体，装配体中每个零件都处于其位置；不保留颜色、名称、装配树或 PMI |
| BREP（OpenCASCADE） | `.brep` | 是，作为以三角面读取的实体（曲面绘制为面片；文件中的平面、圆柱、圆锥、球和环面得以保留，以便精确导出）：[打开和保存 OpenCASCADE BREP 文件](topic:brep-files) | {{ui:BREP (OpenCASCADE B-rep)}} | mm（该格式没有单位：需询问） | Z，或如你指定则为 Y | 实体、壳和面，连同其放置和空洞；不保留颜色、名称或装配树 |
| `.3dm` | `.3dm` | 是，作为由其网格和曲面构成的一个实体（已保存的渲染网格，否则进行细分）：[打开 .3dm 模型](topic:open-3dm-files) | | 来自文件的单位 | Z，或如你指定则为 Y | 网格、多重曲面、拉伸体以及块的放置，作为一个实体；不保留曲线、颜色、图层或名称 |
| .sc 设计 | `.sc` `.solidcraft` | 是，由文件中保存的实体读取，作为装配体或一个零件，由网格内核构建（为面片，而非精确）；精确几何可以保存为 STEP：[打开 .sc 设计文件](topic:open-sc-files) | 否 | mm | Z | 带有名称且各具一种颜色的实体，以及可供阅读的特征列表；不保留可编辑的历史记录、草图、连接件或图纸。没有已保存实体的文件仅显示其特征列表和导入的文件 |
| SolidWorks 零件和装配体 | `.sldprt` `.sldasm` | 是，作为新零件或装配体，由网格内核构建（为面片，而非精确）：[打开 .sldprt 和 .sldasm 文件](topic:open-solidworks-files) | 否 | mm | Y | 实体；选择零件文件时，装配体的零件会处于其位置；可阅读的特征列表。不保留可编辑的历史记录、草图、配合、颜色或图纸。并非每个文件都能打开 |
| FreeCAD | `.FCStd` | 是，作为新零件，由网格内核构建（为面片，而非精确）：[打开 FreeCAD 文件](topic:open-fcstd-files) | 否 | mm | Z | 由其保存的形状得到的实体、草图，以及在每一步都匹配时某个实体的特征历史记录；不保留颜色、公式、装配体或图纸 |
| STEP AP242，精确 | `.step` | | {{ui:STEP AP242 (exact solid)}} | mm | Z | 一个精确实体：平面、圆柱、圆锥、球和环面均为其真实曲面，真实的圆和直线为边；样条侧面、建模螺纹、网格实体以及 STEP 文件的样条曲面仍为面片。用于其他 CAD 和 CAM 程序的 STEP |
| BREP，精确 | `.brep` | | {{ui:BREP (OpenCASCADE B-rep)}} | mm | Z | 与精确 STEP 相同的精确实体，以 OpenCASCADE 的文本 B-rep 形式保存：真实曲面和边曲线，每个面上都有曲线，圆形面闭合处有接缝：[打开和保存 OpenCASCADE BREP 文件](topic:brep-files) |
| STEP AP214，精确 | `.step` | | {{ui:STEP AP214 (exact solid)}} | mm | Z | 同一精确实体，采用较早的 AP214 模式，供仅能读取该模式的程序使用 |
| STEP AP242，面片 | `.step` | | {{ui:STEP (faceted, mesh kernel)}} | mm | Y | 由平面组成的闭合实体：圆形曲面为面片。供拒绝精确文件的程序使用 |
| STEP AP214，面片 | `.step` | | {{ui:STEP AP214 (faceted, mesh kernel)}} | mm | Y | 同一实体，采用较早的 AP214 模式，供仅能读取该模式的程序使用 |
| USD 包 | `.usdz` | 否 | {{ui:USD package (.usdz)}} | m | Z | 带有材质、体积和质量的实体；装配体中每个零件仅一次，并放置每个副本：[导出为 USD](topic:usd) |
| IFC 4 | `.ifc` | 否 | {{ui:IFC 4 (with every property)}} | mm | Z | 以三角面表示的形状、材质、每个参数、标题栏、数量；装配体的零件以类型形式保存，其副本则已放置 |
| DXF，作为草图 | `.dxf` | 是，作为你选择的平面上的草图：线、圆弧、圆、多段线、椭圆、样条、点、块副本；单位来自文件或你的选择：[将 DXF 图纸作为草图打开](topic:open-dxf-sketch) | | mm（来自文件的单位） | 草图平面的 x、y | 文本和二进制 DXF；不保留文字、尺寸或填充 |
| DXF 2000，草图或面 | `.dxf` | 否 | {{ui:DXF 2000}} | mm | 草图或面自身的 x、y | 与 R12 相同，但草图为真实样条，面为闭合多段线 |
| DXF R12，草图 | `.dxf` | 否 | 选择草图时使用 {{ui:DXF of the sketch or flat face}} | mm | 草图自身的 x、y | 线、真实圆弧和圆、点；图层 PROFILE、CONSTRUCTION、POINTS |
| DXF R12，面 | `.dxf` | 否 | 选择平面面时使用 {{ui:DXF of the sketch or flat face}} | mm | 面自身的 x、y | 面的轮廓：圆孔为真实圆，其余为闭合多段线（圆形边为面片） |
| PDF 图纸 | `.pdf` | 否 | {{ui:Drawing (PDF): views, section, detail, GD&T}} | A3 图纸上的 mm | | 由面片绘制的前视、上视、右视、等轴测、剖面和局部视图，隐藏线、总尺寸、GD&T 符号、标题栏 |

## PartCraft 文件

两者都是纯文本（JSON）。实体从不被存储：PartCraft 会根据历史记录重新构建它，因此文件很小，并且始终与历史记录一致。

- 每个文件都有一个版本号。本构建会以能容纳所用内容的最低版本保存每个零件文件（2 至 5；由网格创建的实体需要 5），并能打开所有较旧的版本。较新版本的 PartCraft 所保存的文件会被拒绝，并附上同时注明两个版本的消息。
- 打开文件时会检查每个值。名称会去除控制字符；超出范围的数字、对缺失特征的引用以及未知的特征类型会被拒绝，并附上简明的原因。
- 除非你了解其格式，否则请勿手动编辑这些文件。无法通过检查的文件将无法打开。
- 较早版本中导入的大型 STEP 实体可能使零件超过 50 MB（PartCraft 作为零件文件可打开的最大值）（见[故障排除](topic:troubleshooting#file-problems)）。

## 面片与精确度

STL 和 3MF 始终由面片组成，其精细程度由**曲线**设置决定；面 DXF 也是如此，圆孔除外，它们是真实的圆。草图 DXF 具有真实的圆弧和圆，因为它直接来自草图。本版本使用网格内核构建每个零件，因此图纸的视图（包括剖面）同样由面片构成。精确 STEP 导出是例外：内核知道每个面的真实曲面（来自草图，或来自打开该实体所用的 STEP 文件），因此无论**曲线**如何设置，圆形面都会被写为真实的圆柱、圆锥、球和环面（见[导出用于打印、STEP 和 DXF](topic:export-files#for-other-cad-programs-step)）。

## 本版本不支持

| 格式 | 状态 |
|---|---|
| IGES、OpenUSD、Fusion、Inventor、CATIA V5、NX、Creo、Solid Edge、ACIS、Creo View、eDrawings、Alibre、IronCAD（仅打开） | 是，作为由三角面组成的实体，通过转换引擎（实验室版本）：[打开 IGES、Inventor、Fusion、CATIA 和其他 CAD 文件](topic:open-other-cad-files)。以毫米计。无历史记录、草图、颜色或名称；仅为曲面或网格的实体会被略去；每个读取器的报告说明了其测试程度 |
| glTF、Parasolid（导入或导出）；IGES 和 ACIS 保存；OBJ 导出 | 尚未实现 |
| DWG | 仅由[变体包](topic:variant-pack)写入，作为每个配置的图纸。不读取，也没有其他导出。请导出 DXF；每个 CAD 程序都能打开 R12 DXF |
| 装配体 STEP 和装配体的图纸 | 尚未实现。请将每个零件导出为精确 STEP；STL、3MF 和物料清单可从装配体导出 |
| 其他程序的原生零件和装配体文件（`.3dm` 除外，它作为一个实体打开；FreeCAD `.FCStd` 作为零件打开；`.sc` / `.solidcraft` 设计从其保存的实体打开；`.sldprt` / `.sldasm` 作为由三角面组成的实体打开） | 尚未实现 |

另请参见[尚未实现的功能](topic:not-built-yet)。

---
title: 导出用于打印、STEP 和 DXF 的文件
summary: 将零件导出为用于 3D 打印的 STL 或 3MF，导出为供其他 CAD 和 CAM 程序使用的精确 STEP 实体，以及将草图或平面导出为供激光和水刀切割使用的 DXF。
keywords: 导出, 另存为, ifc, bim, 属性集, stl, 3mf, 3d 打印, 切片, step, stp, brep, opencascade, 精确 step, b-rep, ap242, ap214, cam, 机加工车间, 铣削, dxf, 激光, 水刀, cnc, 平面展开, 轮廓, 网格, 面片
from: 5ea83ae3
---

导出文件是其他格式的副本。请同时保留 `.partcraft.json` 文件：它是 PartCraft 唯一能够再次打开并编辑的文件。

所有导出均针对屏幕上的零件，单位为毫米。在装配体中，STL、3MF、FBX、STEP 和图纸（PDF）会改为导出整个装配体：参见 [零件清单、分解视图与移动零件](topic:assembly-bom-explode)。要打印装配体中的零件（每个零件平放在工作台上），请使用 {{ui:Parts for printing (assembly on the bed)…}}：参见 [打印装配体的零件](topic:print-assembly-parts)。如果尚无实体："There is no solid to export yet."

## 用于 3D 打印：STL 或 3MF

1. 可选：如需圆滑的圆形表面，请点击空白处使未选择任何对象，然后在右侧面板中将 **Curves** 设为 **Fine (128 per turn)** 或 **Very fine (256 per turn)**。STL 和 3MF 始终由三角面组成。
2. 选择 {{ui:Export}}，然后选择 {{ui:STL, for 3D printing}} 或 {{ui:3MF, for 3D printing}}。
3. 文件开始下载。状态栏显示例如 "Exported Part1.stl (binary, mm, Z up, 1536 triangles)."

两种格式均为 **Z 轴向上**，这是打印机和切片软件所期望的。PartCraft 自身的世界坐标为 Y 轴向上，因此导出时会旋转零件：在 PartCraft 中向上的方向（与顶面垂直）在切片软件中同样向上，在顶面绘制的草图则平放在打印平台上。如有需要，请在切片软件中设置最终方向。

3MF 是一种较新、较小的格式，切片软件读取时会包含单位信息。如果某个程序不支持 3MF，请使用 STL。

如需先检查零件是否封闭、能否放入打印机平台以及能否平稳放置于平面上，请使用 {{ui:Export}} › {{ui:Check for 3D printing (STL or 3MF)…}}：参见 [为 3D 打印准备零件](topic:print-3d)。

## 用于动画和游戏程序：FBX

选择 {{ui:Export}} › {{ui:FBX, with materials and names (.fbx)}}。文件开始下载，状态栏显示例如 "Exported Part1.fbx (FBX binary 7.4, millimeters, Y up, 12 triangles, with normals and a material)."

- 文件为 **FBX 7.4 二进制格式**，单位为毫米，使用模型自身的数值，并且按 PartCraft 的绘制方式为 **Y 轴向上**。单位和向上方向均写入文件，因此转换为其他单位的程序会得到正确的尺寸。
- 零件为一个带名称的对象，包含其法线（平面保持平整，圆形面保持光滑，锐边保持锐利），并带有一种以零件材料命名的材质，颜色为浅钢灰色。零件没有纹理坐标，文件中也没有。
- 在装配体中，每个放置位置都会导出为以实例命名的对象，并归入一个以装配体命名的对象之下。被放置多次的零件是一个共享的形状。

## 用于其他 CAD 程序：STEP

选择 {{ui:Export}}，然后选择 {{ui:STEP AP242 (exact solid)}}。它会将零件写为一个精确实体，单位为毫米，并转为 Z 轴向上。圆形面被写为真正的圆柱、圆锥、球面和环面，其边缘为真正的圆，因此其他程序可将孔识别为孔。从 STEP 文件打开的实体会保留该文件中的平面、圆柱、圆锥、球面和环面，因此它们同样以精确形式导出。没有此类曲面的面（样条曲线的侧面、建模螺纹、来自 STL、OBJ 或 3MF 网格的实体、STEP 文件中的样条曲线、扫描和旋转生成的面）则在同一实体中保持为平面面片，状态栏会说明数量。状态栏显示例如 "Exported Flange.step (AP242, exact solid, mm, Z up): 14 faces on their true surfaces (10 cylindrical, 1 conical, 0 spherical, 0 toroidal), 0 fitted edge curves." 文件仅包含实体：没有历史、草图或图纸。如果另一个程序只读取 AP214，请选择 {{ui:STEP AP214 (exact solid)}}：即同一实体，但采用较旧的架构。

精确与非精确的部分：

- 平面、圆柱（孔、凸台、直线边上的圆角）、圆锥（埋头孔、锥度）、球面和环面是精确的，它们的直线、圆形和椭圆形边缘也是精确的。**Curves** 设置不会改变它们。
- 两个圆形面相交处（例如钻穿轴的孔），边缘是拟合到两个曲面上的光滑曲线，误差在 0.00001 mm 以内；"fitted edge curves" 会对其计数。
- 零件内部的封闭空腔会被写为实体的空洞。多个独立的实体会被写为多个实体。
- 装配体尚不能导出为精确 STEP：请逐个导出零件。

该文件已通过 OpenCascade 读回进行检查，它报告的有效实体及体积与手算结果一致。它尚未在每一种 CAD 或 CAM 程序中打开过；如果某个程序拒绝该文件，{{ui:STEP (faceted, mesh kernel)}} 会以平面面的形式写出相同的形状（采用 PartCraft 自身的坐标系，Y 轴向上）。请通过 {{ui:Help}} › {{ui:Report a problem}} 告诉我们。

对于机加工，Manufacture 工作区还会以设置中的工件坐标系写出精确实体：参见 [生成刀具路径和 G 代码](topic:manufacture#exact-step-for-the-shop)。

## 用于基于 OpenCASCADE 的程序：BREP

选择 {{ui:Export}}，然后选择 {{ui:BREP (OpenCASCADE B-rep)}}。它将与上述 STEP 相同的精确实体写为 OpenCASCADE 自身的文本 B-rep（`.brep`），单位为毫米，Z 轴向上，每个面上都有曲线，并包含该格式所需的接缝。[打开和保存 OpenCASCADE BREP 文件](topic:brep-files) 说明了其内容以及它与 STEP 的区别。

## 用于 BIM 程序：包含全部属性的 IFC

选择 {{ui:Export}}，然后选择 {{ui:IFC 4 (with every property)}}，并选择 {{ui:IFC version}}：{{ui:IFC 4.3 (ADD2)}} 或 {{ui:IFC4 (ADD2 TC1)}}（最后一次的选择会高亮显示；变体包中也有同样的选择）。IFC 4.3 先被写为 IFC4，然后根据 4.3 架构逐项检查后升级为 4.3；状态栏会显示升级过程产生了多少条说明，并显示前几条。该文件将零件写为用于建筑和工厂模型的 IFC 4 构件，其形状为三角面（Z 轴向上，单位为毫米），并将 PartCraft 所了解的信息作为属性集写入：

| 属性集 | 包含内容 |
|---|---|
| **PartCraft_Part** | 名称、材料及其密度、当前配置、实体数量；在装配体中还包括零件编号和描述 |
| **PartCraft_Parameters** | 零件的每个参数及其数值；公式的表达式和备注位于该属性的描述中 |
| **PartCraft_TitleBlock** | 您填写的图纸标题栏字段（标题、图号、修订、公司、绘制人、校核人及批准人、日期、表面处理、一般公差）以及图幅 |
| **Qto_BuildingElementProxyQuantities**、**PartCraft_Quantities** | 体积、表面积、质量（如有材料）以及整体尺寸 |

材料作为 IFC 材料附加，图号即为构件的标记。在装配体中，每个零件作为一种类型写入一次，其中包含其属性；每个副本则按装配体放置的位置写入，并在 **PartCraft_Instance** 中包含其自身的数值：名称、材料清单中的序号，以及它是否为固定零件。

## 用于激光、水刀或 CNC 轮廓：DXF

两种 DXF：R12 版本（所有 CAD 和 CAM 程序均可打开）或 DXF 2000（导出菜单中的 {{ui:DXF 2000}}，为较新的程序写入真正的样条曲线和多段线；平面展开图有自己的 {{ui:Save DXF 2000}}）。

### 草图

1. 在历史中选择该草图（或将其打开）。
2. 选择 {{ui:Export}}，然后选择 {{ui:DXF of the sketch or flat face}}。（草图的右侧面板也有 {{ui:Export as DXF}}。）

您将获得 `<零件> - <草图>.dxf`，位于草图自身的坐标中：直线、真正的圆弧和圆位于图层 **PROFILE**，构造几何位于 **CONSTRUCTION**，松散的点位于 **POINTS**。

### 实体的平面

1. 在视图中点击一个平面（例如带孔的板的顶面）。
2. 在右侧面板中选择 {{ui:Export face as DXF}}，或选择 {{ui:Export}}，然后选择 {{ui:DXF of the sketch or flat face}}。

您将获得 `<零件> - face.dxf`：该面的轮廓以及其中的每一个孔。圆孔（圆柱与该面相交形成的完整圆：钻孔，或打开的 STEP 文件中的孔）被写为真正的圆，其圆心和半径与孔本身相同。其他所有轮廓均为闭合多段线，其圆形边缘（圆角、槽、圆弧）则为其面片；因此，如果切割头需要紧密跟随这些边缘，请先将 **Curves** 设为 Fine。状态栏会说明有多少条轮廓、其中有多少是真正的圆以及该面的面积。

如果既未选择草图也未选择平面："Open or select a sketch, or pick a flat face, to export DXF."

## 图纸

PDF 图纸有其自己的操作说明：[制作图纸](topic:drawing-pdf)。

## 不可用的格式

此版本不导出 glTF、OBJ、IGES 和 Parasolid。DWG 仅由变体包写入，作为各配置的图纸：参见 [从配置制作变体包](topic:variant-pack)。另请参见 [文件格式](topic:file-formats)。

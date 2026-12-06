---
title: 拉伸凸台并切穿
summary: 使用拉伸将草图转换为实体，设置盲深、中面、直至或双向深度、锥度或草图的一个轮廓，然后在面上绘制草图并用切除来加工型腔或贯穿的槽。
keywords: 起始偏移, 从面开始, 从距离开始, 同一草图的多个特征, 拉伸, 凸台, 拉伸凸台, 切除, 拉伸切除, 型腔, 贯穿全部, 盲孔, 中面, 反向, 深度, 切除拉伸, 凸台拉伸, 垫块, 直至面, 直至下一个面, 直至顶点, 距曲面偏移, 方向 2, 双向, 拉伸时拔模, 锥度, 轮廓, 区域, 所选轮廓
from: cae1a47f
---

{{ui:Extrude}} 将草图的闭合轮廓沿其平面垂直推出，以生成实体。{{ui:Cut}} 做法相同，但会去除材料。两者在本质上是同一种特征；您以后可以将一个切换为另一个。

## 拉伸凸台

1. 绘制一个闭合轮廓并闭合草图（参见 [绘制您的第一个草图](topic:sketch-basics)）。它保持被选中。
2. 选择 {{ui:Extrude}}。

会出现一个 10 mm 的实体，"Extrude1" 加入历史，其草图缩进显示在其下方，状态栏显示 "Extrude1 added. Change its numbers on the right."

**使用哪个草图：**即您刚闭合的草图，或历史中选中的草图。未选择任何对象时，PartCraft 使用最近的、尚未被任何特征使用的草图。如果没有这样的草图："Make a sketch first: pick a plane, Sketch, draw a closed profile, Exit."

### 设置深度和方向

在右侧面板中：

| 设置 | 选项 | 默认值 |
|---|---|---|
| **Operation** | Boss（增加材料）、Cut（去除材料）、Intersect（保留重叠部分）、New body（在此版本中尚未实现：它需要精确内核） | Boss |
| **End** | Blind（一个深度）、Mid-plane（双向）、Through all（贯穿全部）、Up to face or plane（直至面或平面）、Up to next face（直至下一个面）、Up to vertex（直至顶点）、Offset from face（距面偏移） | Blind |
| **Depth (mm)** | 大于零的任意尺寸（对 Blind 和 Mid-plane 显示） | 10 |
| **Reverse direction** | 向草图平面的另一侧生长（对 Mid-plane 不显示） | 关 |
| **Start** | From the sketch plane（从草图平面开始）、Offset from the sketch plane（距草图平面偏移）、From a face or plane（从面或平面开始，见下文） | From the sketch plane |

输入数字并按 {{key:Enter}} 或 {{key:Tab}}：零件立即重建。**Mid-plane** 将深度的一半放在草图平面的每一侧。

### 起始位置

**Start** 指定特征从何处开始。默认值 **From the sketch plane** 从草图处开始。另外两个选项可让您在无需绘制额外偏移平面的情况下，由同一草图构建多个特征：

- **Offset from the sketch plane**：输入 **Start offset (mm)**。正数会使起点沿特征延伸的方向移动（凸台从草图平面向外生长，切除则进入实体）；负数则使起点向后移动。**Reverse direction** 会同时翻转特征方向和正偏移的方向。
- **From a face or plane**：选择一个平面（点击 Pick，然后点击该面）或一个参考平面。它必须与草图平行。如果不平行："The face or plane it starts from is not parallel to the sketch." 模型变化时，起点会随面移动。

轮廓即草图的轮廓，只是移动到了起点。其他所有量都以起点为基准度量：**Blind** 深度、**Mid-plane**（以起点为中心）、**Second direction**、**Through all** 以及下文的"直至"类终点。位于起点之后的终点会以与之前相同的"在后方"消息失败，例如偏移量已经越过的面。使用 **Up to next face** 时，起点已经越过的面不计入。旋转特征同样提供 **From the sketch plane** 和 **Offset** 选项（正偏移沿草图法线方向）；它没有面起点。无论是否启用精确实体，两种内核均可构建它。

### 直至某个面、下一个面或顶点

这些终点在所有版本中均可使用，无论是否添加了精确实体插件：

- **Up to face or plane**：**Up to** 可选择一个平面（点击 Pick，然后点击该面）或参考平面。与草图平行的面给出精确深度；倾斜的面则在斜面上截断终点。如果该面位于草图后方："… Try Reverse direction."
- **Up to next face**：在草图前方，停在拉伸所遇到的实体的第一个平面处（草图所在的面不计入）。如果该面是曲面，则会提示：请使用深度，或对平面使用 Up to face。
- **Up to vertex**：停在与顶点齐平的位置（点击边的末端附近）或点特征处。
- **Offset from face**：与 Up to face 相似，但在该面前停在 **Offset (mm)** 处（沿面的垂直方向度量）。

这些终点适用于 **Add** 和 **Cut**，也可与 **Reverse direction** 配合使用。它们只有一个方向，因此不能与第二方向同时使用（特征会提示此点），同时也不会与锥度一同构建。直至曲面的终点尚未实现：参见 [尚未实现的功能](topic:not-built-yet)。

### 双向、锥度与单一轮廓

- **Second direction**（Blind）：还会向草图的另一侧拉伸 **Second depth (mm)**。
- **Taper (°)**：侧壁随着延伸而向内倾斜（负值则向外），类似拔模；仅限单向。此版本尚未实现（需要精确内核）：请保持为 0。
- **Regions**：点击 **Pick regions**，然后在要拉伸的环内点击；只使用这些区域（圆在方形内：点击圆内得到圆柱，点击两者之间得到带孔的板）。点击 **All** 则恢复为所有环。

在这些设置下方，**Sketch dimensions** 列出草图的驱动尺寸，因此无需打开草图即可修改轮廓的尺寸。

:::note
**Through all 仅适用于切除。** 凸台设为 Through all 会失败，并显示 "Through all is for cuts. Use a depth for a boss."。将特征从 Cut 切换回 Boss 时，Through all 会自动变为 Blind。
:::

## 切除型腔

1. 点击您要切入的平面。该面高亮显示，右侧面板显示 **Face**。
2. 选择 {{ui:Sketch on this face}}（或工具栏中的 {{ui:Sketch}}）。
3. 绘制型腔的轮廓，例如矩形，并为其标注尺寸。
4. 选择 {{ui:Exit}}。
5. 选择 {{ui:Cut}}。它默认为 **Through all**：将材料完全贯穿零件去除。
6. 对于型腔，将 **End** 设为 **Blind (a depth)**，并输入 **Depth (mm)**。

切除会进入材料，远离您绘制草图所在的面。如果状态栏显示 "There is nothing to cut on that side of the sketch. Try the other direction."，请勾选 **Reverse direction**。

绘制在型腔底面上的草图会跟随底面：修改型腔深度，草图也会随之移动。

## 拉出或推入整个面

要使某个面突出或凹陷，您无需绘制其轮廓。点击该平面，然后在右侧面板中：

- {{ui:Extrude from it}} 将该面拉出：PartCraft 会在该面上添加一个包含其轮廓的草图（面上的孔保持为孔），以及一个 10 mm 的拉伸。
- {{ui:Cut into it}} 将该面推入：相同的草图，以及一个进入零件一半深度的切除。

两者均为一步：{{key:Mod+Z}} 会同时撤销草图和特征。新特征处于选中状态，因此您可以立即输入一个数字，并按 {{key:Enter}} 设置其深度。轮廓会作为固定的直线和圆弧复制，因此不会跟随之后对该面的修改。如果轮廓的一部分无法复制（自由曲线），草图会以能复制的部分打开；完成草图后，选择 {{ui:Exit}}，然后选择 {{ui:Extrude}} 或 {{ui:Cut}}。

## 带岛的轮廓

一个草图可以包含多个闭合环。并排的环会成为各自独立的凸台（或切除）；位于另一个环内部的环则会成为凸台中的孔。例如，一个矩形内含两个圆，拉伸后为带两个孔的板。

如果只使用部分环，请通过 **Regions**（见上文）选择它们；同一草图的其他环可供另一个特征使用。

## 之后编辑

- 点击历史中的 "Extrude1" 即可重新打开其设置。
- 双击其草图（缩进显示在其下方）即可打开草图；关闭草图后会重建。
- 有关压缩、回滚、重新排序和删除，参见 [通过历史修改零件](topic:edit-history)。

## 常见消息

| 消息 | 处理方法 |
|---|---|
| "The sketch has no closed profile to extrude." | 草图中没有由实线构成的闭合环。闭合缺口，或用 {{key:Q}} 将构造线切换回实线 |
| "The profile is open: an end at (x, y) is not joined to anything." | 打开草图，并将该端点与下一条直线连接 |
| "There is nothing to cut yet." | 切除需要有实体可切。请先制作凸台 |
| "Nothing is left of the part after this." | 切除移除了全部材料。检查其尺寸和方向 |

更多内容参见 [故障排除](topic:troubleshooting)。

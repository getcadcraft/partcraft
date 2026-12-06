---
title: 菜单、按键和鼠标
summary: 选择与您现有工作方式相符的菜单样式，为任何命令指定您自己的按键，将命令移至功能区的其他选项卡，并设置滚轮及每个鼠标按键在三维视图中的作用。
keywords: 菜单样式, 菜单, 功能区, 工具栏, 特征树, 键盘快捷键, 热键, 按键, 自定义, 重新映射, 重新绑定, 鼠标, 滚轮, 反转, 缩放方向, 中键, 转动, 平移, 导出, 导入, 切换, 熟悉
from: 9ac89281
---

无论通过哪种方式访问，PartCraft 的命令都是相同的。**菜单样式**只决定它们在屏幕上的位置、名称以及运行它们的按键。在 {{ui:Settings}}（{{key:Mod+,}}）› {{ui:PartCraft}} › {{ui:Menus, keys and mouse}} 中选择一种样式；更改立即生效，并由本浏览器记住。

## 两种样式

| 样式 | 您将获得 |
|---|---|
| {{ui:PartCraft}} | PartCraft 自身的工具栏：File、Edit、View、工作区切换器，然后是 Sketch、Features、Drawing 和 Assembly（或您所在工作区的工具）。按键 {{key:S}} 草图，{{key:F}} 适配，{{key:M}} 测量，{{key:X}} 剖视图。起始样式。 |
| {{ui:Feature tree}} | 按照基于特征的机械 CAD 程序的布局排列的功能区：包含 {{ui:File}} 菜单（含所有导出）、快捷按钮，以及选项卡 {{ui:Features}}、{{ui:Sketch}}、{{ui:Surfaces}}、{{ui:Evaluate}}、{{ui:Drawing}}、{{ui:Assembly}}、{{ui:Studies}}（各工作区及其工具）、{{ui:Illustrate}}（Illustrate 工作区的手动工具；其工具会先切换到 Illustrate）和 {{ui:View}}。{{ui:Features}} 以 {{ui:Sketch}} 开始，因为零件始于草图。额外的按键：{{key:E}} 拉伸，{{key:H}} 孔，以及 {{key:V}} 加字母选择视图：{{key:V}} {{key:F}} 前视，{{key:V}} {{key:B}} 后视，{{key:V}} {{key:T}} 顶视，{{key:V}} {{key:O}} 底视，{{key:V}} {{key:R}} 右视，{{key:V}} {{key:L}} 左视，{{key:V}} {{key:I}} 等轴测，{{key:V}} {{key:N}} 法向。在三维视图中，中键旋转，{{key:Shift}} 加中键平移，右键平移，左键仅用于选取。 |

所有样式都保留 {{key:Mod+Z}}、{{key:Mod+Y}}、{{key:Mod+S}}、{{key:Mod+O}}、{{key:Mod+C}}、{{key:Mod+X}}、{{key:Mod+V}}、{{key:Mod+D}} 和 {{key:Mod+A}}。

其他工作区的工具会先切换到其所在的工作区；在其他工作区中选择的设计工具会先返回到设计工作区。草图工具需要先有草图，图纸工具需要图纸页，装配体工具需要装配体：状态栏会说明需要先做什么。

:::tip
在草图内、图纸页上、装配体中以及其他工作区中，字母键在这些地方保留其自身的含义（{{key:L}} 直线，{{key:R}} 矩形，{{key:J}} 连接 …），在所有样式中均如此。{{key:Delete}}、{{key:Esc}}、{{key:Enter}}、{{key:Tab}}、{{key:Space}} 和方向键始终保持其原有含义。PartCraft 自身布局中的某个按键若被您所选的样式指定给了其他命令，则该按键不起作用，状态栏会说明其命令已被移至何处。
:::

## 自定义

1. 选择与您所需最接近的样式，然后点击 {{ui:Customize…}}。
2. 在 {{ui:Keys and menus}} 中找到一个命令（搜索框可以帮助您）。点击 {{ui:Add a key}} 并按下按键，或依次按两个键。点击某个按键即可将其取消。
3. 对于功能区，{{ui:Where it sits}} 可将命令移至另一个选项卡和面板、移至 {{ui:File}} 菜单，或移至 {{ui:Keys only}}。
4. 在 {{ui:Mouse}} 中，设置滚轮、用于平移草图的按钮，以及每个按钮在三维视图中的作用。
5. 为其命名并点击 {{ui:Save}}。

保存内置样式时会生成您自己的副本（"My Feature tree"）；内置样式本身永不改变。若同一按键被指定给两个命令，或某个按键会在两键组合的第二个键被输入之前运行，则该按键以红色显示，必须先修正才能保存。

## 鼠标

- **鼠标滚轮**：{{ui:Scroll up zooms in}}（起始）或 {{ui:Scroll up zooms out}}，以及缩放速度。触控板的捏合操作始终按手指移动的方向缩放。
- **草图平移方式**：中键、右键，或两者。在草图中，右键仍会结束工具的当前步骤。若开启了可选的[标记菜单](topic:marking-menu)，则未拖动的右键点击会改为打开命令环（正在运行的草图工具仍会结束其步骤）。
- **三维视图中的拖动**：{{ui:Each view's own}} 保留 PartCraft 的设置（{{ui:Settings}} › {{ui:PartCraft}}：左键旋转，或中键旋转）。或将每个按钮设为旋转、平移、缩放或无；{{key:Shift}} 配合旋转按钮则为平移。不拖动的单击仍会进行选取。

## 随身携带

{{ui:Export}} 会将当前使用的样式保存为一个小的 `.ccinput.json` 文件；{{ui:Import…}} 则从另一台计算机或同事处添加它。导入的文件只能指向 PartCraft 自身的命令：其中其他内容会被忽略，并在状态栏中计数。{{ui:Delete this style}} 删除您自己的样式。

:::note
这些设置保存在本浏览器中。样式卡片下方的 {{ui:Use this style in every app}} 会使每个应用以其对应的样式打开（其自身的工具栏，或功能区），并保留您在各应用中所做的更改。在一个应用中选择另一种样式只会改变该应用。
:::

相关内容：[键盘与鼠标](topic:keyboard) · [PartCraft 设置](topic:settings) · [从其他参数化建模器转入](topic:coming-from)

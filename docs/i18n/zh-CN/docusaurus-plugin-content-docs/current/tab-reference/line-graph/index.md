import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 📉 折线图 {#line-graph}

折线图是 AdvantageScope 中的默认视图，支持连续（数值）字段和离散字段。

<img src="/img/tab-reference/line-graph/line-graph-1.webp" alt="折线图演示" />

_上图所示为英文界面。_

## 视图面板 {#viewer-pane}

将光标置于主图表上方并上下滚动即可缩放，也可以按住 `Shift` 键的同时点击并拖动来框选范围。通过水平滚动（在受支持的设备上）或在图表上点击并拖动即可左右平移。在实时连接状态下，向左滚动会解除对当前时间的锁定，向右滚动到底则会重新锁定到当前时间。

点击图表即可选中某个时间点，右键点击则取消选中。图例中会显示该时间点各字段的数值。选中的时间点会在所有选项卡之间同步，方便你在其他视图中快速定位。

:::tip
所选时间与悬停时间之间的差值会直接叠加显示在图表上，方便你测量时间跨度。时间戳的显示格式可在 [时间戳](/more-features/timestamps) 首选项中调整。
:::

## 控制面板 {#control-pane}

要开始使用，请将字段拖入“左轴”、“右轴”或“离散字段”区域。点击 X 按钮可删除字段；点击眼睛图标或双击字段名称可临时隐藏字段。要移除所有字段，请点击坐标轴标题旁的三个点，然后选择 `全部清除`。你还可以在列表中点击并拖动字段来调整顺序。

点击彩色图标或右键点击字段名称，即可自定义每个字段的颜色和线条样式。

数值字段支持三种显示样式：

- **阶梯线（默认）：** 保持每个数值恒定，直到下一次变化。
- **平滑线：** 用直线段连接记录的采样点。
- **散点：** 将每个记录的采样点绘制为单独的点。注意：仅在数值变化时发布数据的来源（如默认配置下的 NetworkTables）只会在数值发生变化的位置显示点。

离散字段支持三种显示样式：

- **条纹（默认）：** 将每个值显示为带文本标签的填充水平条。
- **图表：** 绘制带文本标签的阶梯状二值或状态轮廓。
- **采样点：** 为每个记录的采样点绘制一条垂直刻度线（数值变化时为全高刻度线，重复值时为较短刻度线），方便观察发布频率和丢包中断情况。

:::tip
要叠加显示机器人模式（自动阶段、遥控阶段或测试模式），请点击“离散字段”旁的三个点，然后选择“显示机器人模式”。

<img src="/img/tab-reference/line-graph/line-graph-2.webp" alt="机器人模式覆盖层" />

_上图所示为英文界面。_
:::

### 调整轴 {#adjusting-axes}

默认情况下，每个坐标轴都会根据可见数据自动调整范围。如需禁用自动调整范围并将范围锁定为当前的最大值与最小值，请点击坐标轴标题旁的三个点，然后选择 `锁定轴`。如需手动调整范围，请选择 `编辑范围...` 并输入目标数值。

<img src="/img/tab-reference/line-graph/line-graph-3.webp" alt="编辑轴范围" height="250" />

_上图所示为英文界面。_

### 积分与求导 {#integration-and-differentiation}

AdvantageScope 可以自动对数值进行积分或求导，时间差值始终以秒为单位。点击坐标轴标题旁的三个点，然后选择 `求导` 或 `积分`。

:::info
导数通过相邻采样点的 [有限差分](https://zh.wikipedia.org/wiki/%E5%B7%AE%E5%88%86) 计算得出。积分用于计算所显示曲线下方的面积：`阶梯线` 字段采用 [左黎曼积分](https://zh.wikipedia.org/wiki/%E9%BB%8E%E6%9B%BC%E5%92%8C)（即使省略了重复采样点也能得到精确结果），而 `平滑线` 和 `散点` 字段采用 [梯形法积分](https://zh.wikipedia.org/wiki/%E6%A2%AF%E5%BD%A2%E5%85%AC%E5%BC%8F)。
:::

## 警告 {#alerts}

将警告组拖入“离散字段”区域，即可可视化来自 WPILib [警告](https://docs.wpilib.org/zh-cn/stable/docs/software/telemetry/persistent-alerts.html) API 的数据，效果如下图所示。

<img src="/img/tab-reference/line-graph/line-graph-4.webp" alt="警告可视化" />

_上图所示为英文界面。_

## 命令 {#commands}

将记录的 `Scheduler` 字段拖入“离散字段”区域，即可可视化来自 WPILib Commands v3 `Scheduler` 的数据。正在运行的命令会渲染为时间轴色块，嵌套的子命令会分组显示在其父命令内部，并标注每个命令的名称和机构依赖。图例会显示所选时间或悬停时间下正在运行的命令数量。

<img src="/img/tab-reference/line-graph/line-graph-5.webp" alt="命令可视化" />

_上图所示为英文界面。_

点击彩色图标或右键点击字段名称，即可自定义可视化效果：

- **深度：**按嵌套深度筛选命令（`全部`、`仅根命令`、`深度 1`、`深度 2` 或 `深度 3`）。
- **最短时长：**隐藏持续时间短于所选阈值的命令（`无`、`20 ms`、`50 ms`、`100 ms`、`250 ms`、`500 ms` 或 `1 s`）。
- **机构依赖：**筛选为 `全部`、`有依赖` 或 `无依赖`。
- **配色方案：**支持 `按机构`（仅依赖单个机构的命令会按机构分配固定颜色，无依赖或依赖多个机构的命令则使用中性色）、`按深度` 或 `按运行顺序` 为命令着色。
- **显示边框：**切换是否显示命令色块的边框（`是` 或 `否`）。
- **默认命令：**选择 `显示` 或 `隐藏` 默认命令（隐藏时也会一并排除默认命令的子命令）。

要发布调度器数据，请定期将 `Scheduler.getDefault()` 作为 protobuf 记录到日志中：

<Tabs groupId="library">
<TabItem value="wpilib-java" label="WPILib (Java)" default>

```java
periodic() {
  Telemetry.log("Scheduler", Scheduler.getDefault());
}
```

</TabItem>
<TabItem value="advantagekit" label="AdvantageKit">

```java
periodic() {
  Logger.recordOutput("Scheduler", Scheduler.getDefault());
}
```

</TabItem>
</Tabs>

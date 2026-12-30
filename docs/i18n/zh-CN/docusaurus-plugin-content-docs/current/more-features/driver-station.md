---
sidebar_position: 3
sidebar_label: "🎮 FIRST 操控站"
---

# 🎮 _FIRST_ 操控站 {#first-driver-station}

AdvantageScope 与 [*FIRST*® 操控站 (_FIRST_ Driver Station)](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) 深度集成，可简化比赛实时监控与赛后日志分析。你既可以直接在 _FIRST_ 操控站内使用（通过 [AdvantageScope Lite](/more-features/advantagescope-lite)），也可以通过 AdvantageScope 桌面应用使用。

## 从操控站访问 AdvantageScope {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite) 已内置于 _FIRST_ 操控站中，无需单独安装。点击 _FIRST_ 操控站中的 ⚙️ 图标并选择 **Open Log Viewer in Browser**，或直接在浏览器中访问 `http://localhost:6768/ascope` 即可打开。

<img src="/img/tutorials/taking-control-1.webp" alt="从 FIRST 操控站打开 AdvantageScope Lite" />

从 _FIRST_ 操控站启动后：

- AdvantageScope 会自动实时连接到操控站，并以 [默认操控站布局](#default-layout) 打开。
- 你可以通过 `文件` > `打开日志...` 打开已保存的操控站 `.wpilog` 文件，也可以直接将外部操控站日志文件拖放到窗口中打开。
- 随时可以通过 `选项卡` > `重置为默认布局` 将布局恢复为默认设置。
- 你可以在 `应用程序` > `设置语言` 中切换界面语言；如果操控站开启了 **强制英文** 设置，界面会自动遵循该设置。

## 使用桌面应用 {#desktop-application}

AdvantageScope 桌面应用完整支持操控站实时数据与已保存的操控站日志：

- 与 _FIRST_ 操控站运行在同一台电脑上时，点击 `文件` > `连接到操控站`（或在 macOS 上按 `Ctrl+Option+Shift+K` / 在 Windows 和 Linux 上按 `Ctrl+Alt+Shift+K`），无需任何配置即可实时接收 DS 诊断数据。
- 实时连接到 _FIRST_ 操控站或打开其录制的 `.wpilog` 文件时，应用会自动提示你使用带有默认操控站布局的独立窗口（或复用已有的 DS 布局窗口）。
- 任意桌面窗口均可通过 `文件` > `重置为 DS 布局` 手动切换为操控站布局。
- 通过 `文件` > `添加新日志...` 可将操控站日志与机器人上的 `.wpilog` 文件合并，并自动对齐时间戳，让你将机器人遥测数据与网络指标、电池电压或 FMS 事件直接对比。详细步骤请参阅 🕹️ [掌握控制](/tutorials/taking-control) 教程。

## 默认操控站布局 {#default-layout}

内置的操控站布局包含多张预配置选项卡，专门针对 _FIRST_ 操控站记录的字段进行优化，并为常见信号设置了直观易读的别名。

:::tip
为了保持初始界面简洁，部分选项卡中的额外诊断字段**默认处于隐藏状态**。点击来源列表中任意隐藏字段旁边的眼睛图标即可显示。
:::

### 概览 {#overview}

**概览**选项卡是一个 📉 [折线图](/tab-reference/line-graph)，用于总览整场比赛期间机器人的健康状况。左侧坐标轴绘制电池电压（`0–20 V`），右侧坐标轴绘制机器人 CPU 利用率（`0–100%`）。底部的离散字段用于标记机器人状态、欠压保护 (brownout)、看门狗故障、急停、FMS 连接状态，以及按严重程度分组的当前操控站警报。

<img src="/img/more-features/driver-station/zh-CN/driver-station-1.webp" alt="默认操控站布局中的概览选项卡" />

### 控制台 {#console}

**控制台**选项卡是一个绑定到 `DS:/Dscomm/Console` 的 💬 [控制台](/tab-reference/console) 视图，用于显示机器人控制台输出与操控站事件消息。警告和错误高亮默认开启，同时完整支持 [ANSI 转义序列](/tab-reference/console#ansi-formatting)。点击任意一行，即可将所有选项卡的同步时间轴跳转到该时间戳。

<img src="/img/more-features/driver-station/zh-CN/driver-station-2.webp" alt="默认操控站布局中的控制台选项卡" />

### 电源 {#power}

**电源**选项卡是一个 📉 [折线图](/tab-reference/line-graph)，专注于功耗与电压稳定性分析。左侧坐标轴显示电池电压（`0–20 V`），右侧坐标轴显示全部 24 个配电通道的电流（`0–80 A`），底部还带有欠压保护与电池电压过高警告的离散指示条。

<img src="/img/more-features/driver-station/zh-CN/driver-station-3.webp" alt="默认操控站布局中的电源选项卡" />

### 通信 {#communication}

**通信**选项卡是一个 📉 [折线图](/tab-reference/line-graph)，用于诊断操控站、机器人、无线电与 FMS 之间的网络状况。左侧坐标轴绘制数据包往返时间（`ms`），右侧坐标轴绘制丢失数据包数量，底部离散轨道则跟踪机器人 TCP 连接、机器人代码就绪状态和 FMS 连接。FMS 往返时间、FMS 丢失数据包，以及机器人/无线电/FMS 的 Ping 连通性也已预加载，默认处于隐藏状态。

<img src="/img/more-features/driver-station/zh-CN/driver-station-4.webp" alt="默认操控站布局中的通信选项卡" />

### 系统 {#system}

**系统**选项卡是一个 📉 [折线图](/tab-reference/line-graph)，用于监控机器人主控与操控站电脑的计算及内存资源。左侧坐标轴显示机器人 CPU、DS CPU 和 DS 内存利用率（`0–100%`），右侧坐标轴显示机器人可用 RAM（`GB`）。DS 电池电量与机器人可用存储空间已预加载，默认处于隐藏状态。

<img src="/img/more-features/driver-station/zh-CN/driver-station-5.webp" alt="默认操控站布局中的系统选项卡" />

### CAN {#can}

**CAN** 选项卡是一个 📉 [折线图](/tab-reference/line-graph)，在左侧坐标轴显示 **CAN 总线 0** 至 **CAN 总线 4** 的利用率（`0–100%`），便于在机构高负载运行时快速发现总线饱和或流量尖峰。

<img src="/img/more-features/driver-station/zh-CN/driver-station-6.webp" alt="默认操控站布局中的 CAN 选项卡" />

### 控制器 {#joysticks}

**控制器**选项卡是一个 🎮 [控制器](/tab-reference/joysticks) 视图，用于回放实时或已记录的手柄输入。插槽 0 和 1 默认设为**通用控制器**（插槽 2–5 默认设为**无**），你可以将任意插槽切换为特定的控制器布局（如 Xbox 或 PlayStation 手柄）。

<img src="/img/more-features/driver-station/zh-CN/driver-station-7.webp" alt="默认操控站布局中的控制器选项卡" />

### 电池统计 {#battery-stats}

**电池统计**选项卡是一个 📊 [统计](/tab-reference/statistics) 视图，展示日志中所有**启用**阶段内电池电压的分布直方图（`0–20 V`，步长 `0.5 V`）及汇总指标。

<img src="/img/more-features/driver-station/zh-CN/driver-station-8.webp" alt="默认操控站布局中的电池统计选项卡" />

### 利用率统计 {#utilization-stats}

**利用率统计**选项卡是一个 📊 [统计](/tab-reference/statistics) 视图，展示**启用**阶段内机器人 CPU 与 DS CPU 利用率的分布直方图（`0–100%`，步长 `5%`）及汇总指标；**CAN 总线 0** 至 **CAN 总线 4** 也已预加载，默认处于隐藏状态。

<img src="/img/more-features/driver-station/zh-CN/driver-station-9.webp" alt="默认操控站布局中的利用率统计选项卡" />

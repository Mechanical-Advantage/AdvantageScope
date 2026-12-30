---
sidebar_position: 3
sidebar_label: "🎮 FIRST Driver Station"
---

# 🎮 _FIRST_ Driver Station {#first-driver-station}

AdvantageScope integrates closely with the [*FIRST*® Driver Station](https://docs.wpilib.org/en/stable/docs/software/firstdriverstation) to simplify live match monitoring and post-match log analysis. It can be used both directly inside the _FIRST_ Driver Station (via [AdvantageScope Lite](/more-features/advantagescope-lite)) and through the AdvantageScope desktop application.

## Accessing AdvantageScope from the Driver Station {#accessing-from-ds}

[AdvantageScope Lite](/more-features/advantagescope-lite) is bundled with the _FIRST_ Driver Station and requires no separate installation. To open it, click the ⚙️ icon in the _FIRST_ Driver Station and select **Open Log Viewer in Browser**, or navigate directly to `http://localhost:6768/ascope`.

<img src="/img/tutorials/taking-control-1.webp" alt="Opening AdvantageScope Lite from the FIRST Driver Station" />

When launched from the _FIRST_ Driver Station:

- AdvantageScope connects live to the Driver Station automatically and opens with the [default Driver Station layout](#default-layout).
- Saved Driver Station `.wpilog` files can be opened from `File` > `Open Log...`, and external Driver Station log files can be opened by dragging and dropping them onto the window.
- The layout can be restored to its defaults at any time via `Tabs` > `Reset to Default Layout`.
- The interface language can be changed under `App` > `Set Language`, and automatically respects the Driver Station's **Force English** setting when enabled.

## Using the Desktop Application {#desktop-application}

The AdvantageScope desktop application provides full support for both live Driver Station data and saved Driver Station logs:

- When running on the same computer as the _FIRST_ Driver Station, click `File` > `Connect to Driver Station` (or press `Ctrl+Option+Shift+K` on macOS / `Ctrl+Alt+Shift+K` on Windows/Linux) to stream live DS diagnostics with no configuration required.
- Connecting live to the _FIRST_ Driver Station or opening a `.wpilog` file it recorded automatically prompts to use a dedicated window with the default Driver Station layout (or reuses an existing DS layout window).
- Any desktop window can be switched to the Driver Station layout manually via `File` > `Reset to DS Layout`.
- Driver Station logs can be merged with on-robot `.wpilog` files via `File` > `Add New Log(s)...` with automatic timestamp alignment, allowing you to compare on-robot telemetry directly against network metrics, battery voltage, or FMS events. See the 🕹️ [Taking Control](/tutorials/taking-control) tutorial for a walkthrough.

## Default Driver Station Layout {#default-layout}

The built-in Driver Station layout includes pre-configured tabs tailored to the fields recorded by the _FIRST_ Driver Station. Each tab uses readable aliases for common signals.

:::tip
Several tabs include additional diagnostic fields that are **hidden by default** to keep the initial view uncluttered. Click the eye icon next to any hidden field in the source list to toggle it on.
:::

### Overview {#overview}

The **Overview** tab is a 📉 [Line Graph](/tab-reference/line-graph) providing a high-level summary of robot health throughout a match. Battery voltage (`0–20 V`) is plotted on the left axis and robot CPU utilization (`0–100%`) on the right axis. Along the bottom, discrete fields highlight the robot state, brownouts, watchdog faults, emergency stops, FMS connection status, and active Driver Station alerts grouped by severity.

<img src="/img/more-features/driver-station/en-US/driver-station-1.webp" alt="Overview tab in the default Driver Station layout" />

### Console {#console}

The **Console** tab is a 💬 [Console](/tab-reference/console) view bound to `DS:/Dscomm/Console` showing robot console output and Driver Station event messages. Warning and error highlighting is enabled by default alongside full support for [ANSI escape sequences](/tab-reference/console#ansi-formatting). Clicking any line jumps the synchronized timeline across all tabs to that timestamp.

<img src="/img/more-features/driver-station/en-US/driver-station-2.webp" alt="Console tab in the default Driver Station layout" />

### Power {#power}

The **Power** tab is a 📉 [Line Graph](/tab-reference/line-graph) focused on power draw and voltage stability. Battery voltage (`0–20 V`) is shown on the left axis against all 24 individual power distribution channel currents (`0–80 A`) on the right axis, with discrete indicators along the bottom for brownouts and high-voltage battery warnings.

<img src="/img/more-features/driver-station/en-US/driver-station-3.webp" alt="Power tab in the default Driver Station layout" />

### Communication {#communication}

The **Communication** tab is a 📉 [Line Graph](/tab-reference/line-graph) for diagnosing network health between the Driver Station, robot, radio, and FMS. Round-trip packet time (`ms`) is plotted on the left axis and lost packets on the right axis, with discrete lanes tracking TCP robot connection, user code readiness, and FMS connection. FMS trip time, FMS lost packets, and robot/radio/FMS ping reachability are also pre-loaded and hidden by default.

<img src="/img/more-features/driver-station/en-US/driver-station-4.webp" alt="Communication tab in the default Driver Station layout" />

### System {#system}

The **System** tab is a 📉 [Line Graph](/tab-reference/line-graph) monitoring compute and memory resources on both the robot controller and Driver Station computer. Robot CPU, DS CPU, and DS memory utilization (`0–100%`) are shown on the left axis alongside available robot RAM (`GB`) on the right axis. DS battery level and robot free storage are pre-loaded and hidden by default.

<img src="/img/more-features/driver-station/en-US/driver-station-5.webp" alt="System tab in the default Driver Station layout" />

### CAN {#can}

The **CAN** tab is a 📉 [Line Graph](/tab-reference/line-graph) showing utilization (`0–100%`) on the left axis for **CAN Bus 0** through **CAN Bus 4**, making it easy to spot bus saturation or traffic spikes during heavy mechanism activity.

<img src="/img/more-features/driver-station/en-US/driver-station-6.webp" alt="CAN tab in the default Driver Station layout" />

### Joysticks {#joysticks}

The **Joysticks** tab is a 🎮 [Joysticks](/tab-reference/joysticks) view for replaying live or logged controller inputs. Slots 0 and 1 default to **Generic Joystick** (with slots 2–5 set to **None**), and any slot can be switched to a specific controller layout such as an Xbox or PlayStation controller.

<img src="/img/more-features/driver-station/en-US/driver-station-7.webp" alt="Joysticks tab in the default Driver Station layout" />

### Battery Stats {#battery-stats}

The **Battery Stats** tab is a 📊 [Statistics](/tab-reference/statistics) view showing the distribution histogram (`0–20 V`, `0.5 V` step size) and summary metrics for battery voltage across all **enabled** periods in the log.

<img src="/img/more-features/driver-station/en-US/driver-station-8.webp" alt="Battery Stats tab in the default Driver Station layout" />

### Utilization Stats {#utilization-stats}

The **Utilization Stats** tab is a 📊 [Statistics](/tab-reference/statistics) view showing the distribution histogram (`0–100%`, `5%` step size) and summary metrics during **enabled** periods for robot CPU and DS CPU utilization, with **CAN Bus 0** through **CAN Bus 4** pre-loaded and hidden by default.

<img src="/img/more-features/driver-station/en-US/driver-station-9.webp" alt="Utilization Stats tab in the default Driver Station layout" />

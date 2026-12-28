import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# 📉 Line Graph {#line-graph}

The line graph is the default view in AdvantageScope. It supports both continuous (numerical) and discrete fields.

<img src="/img/tab-reference/line-graph/line-graph-1.webp" alt="Line graph demo" />

## Viewer Pane {#viewer-pane}

To zoom, place the cursor over the main graph and scroll up or down. A range can also be selected by clicking and dragging while holding `Shift`. Move left and right by scrolling horizontally (on supported devices), or by clicking and dragging on the graph. When connected live, scrolling to the left unlocks from the current time, and scrolling all the way to the right locks to the current time again.

Clicking on the graph selects a time, and right-clicking deselects it. The value of each field at that time is displayed in the legend. The selected time is synchronized across all tabs, making it easy to quickly find this location in other views.

:::tip
The delta between the selected and hovered times is displayed as an overlay on the graph, making it easy to measure time ranges. Timestamps are formatted according to the [Timestamps](/more-features/timestamps) preference.
:::

## Control Pane {#control-pane}

To get started, drag a field to one of the three sections (left, right, or discrete). Delete a field using the X button, or hide it temporarily by clicking the eye icon or double-clicking the field name. To remove all fields, click the three dots near the axis title and then `Clear All`. Fields can be rearranged in the list by clicking and dragging.

The color and line style of each field can be customized by clicking the colored icon or right-clicking on the field name.

Numeric fields support three display styles:

- **Stepped (Default):** Holds each value constant until the next change.
- **Smooth:** Connects recorded samples with linear segments.
- **Points:** Plots each recorded sample as an individual point. Note that sources which only publish data when values change (such as NetworkTables by default) will only display points where a value changed.

Discrete fields support four display styles:

- **Stripes (Default):** Shows each value as a labeled bar. Bars switch between light and dark each time the value changes.
- **States:** Shows each value in the same color every time it appears. The first value in the log (or `false`) is gray, so the others stand out. Hover over a bar to see when it started, when it ended, and how long it lasted.
- **Graph:** Draws a labeled line that switches between high and low each time the value changes.
- **Samples:** Draws a line each time a value is recorded. Tall lines are new values, and short lines are repeated values. A gap means nothing was recorded.

:::tip
To overlay the robot mode (autonomous, teleoperated, or utility), click the three dots next to "Discrete Fields" and click "Show Robot Mode".

<img src="/img/tab-reference/line-graph/line-graph-2.webp" alt="Robot mode overlay" />
:::

### Adjusting Axes {#adjusting-axes}

By default, each axis adjusts its range based on the visible data. To disable auto-ranging and lock the range to its current min and max, click the three dots near the axis title and then `Lock Axis`. To manually adjust the range, choose `Edit Range...` and enter the desired values.

<img src="/img/tab-reference/line-graph/line-graph-3.webp" alt="Editing axis range" height="250" />

### Integration & Differentiation {#integration-and-differentiation}

Values can be automatically integrated or differentiated by AdvantageScope. Delta time is always measured in seconds. Click the three dots near the axis title and then select `Differentiate` or `Integrate`.

:::info
Derivatives are calculated using the [finite difference](https://en.wikipedia.org/wiki/Finite_difference) of adjacent samples. Integrals calculate the area under the displayed curve: `Stepped` fields use [left-Riemann integration](https://en.wikipedia.org/wiki/Riemann_sum#Left_rule) (exact even when duplicate samples are omitted), while `Smooth` and `Points` fields use [trapezoidal integration](https://en.wikipedia.org/wiki/Trapezoidal_rule).
:::

## Alerts {#alerts}

Data from the WPILib [alerts](https://docs.wpilib.org/en/stable/docs/software/telemetry/persistent-alerts.html) API can be visualized by dragging the alerts group into the "Discrete Fields" section. An example visualization is shown below.

<img src="/img/tab-reference/line-graph/line-graph-4.webp" alt="Alerts visualization" />

## Commands {#commands}

Data from the WPILib Commands v3 `Scheduler` can be visualized by dragging the logged `Scheduler` field into the "Discrete Fields" section. Running commands are rendered as timeline blocks with nested child commands grouped inside their parent command, labeled with each command's name and mechanism requirements. The legend displays the number of active commands at the selected or hovered time.

<img src="/img/tab-reference/line-graph/line-graph-5.webp" alt="Commands visualization" />

Click the colored icon or right-click on the field name to customize the visualization:

- **Depth:** Filter commands by nesting depth (`All`, `Roots Only`, `Depth 1`, `Depth 2`, or `Depth 3`).
- **Min Duration:** Hide commands shorter than the selected threshold (`None`, `20 ms`, `50 ms`, `100 ms`, `250 ms`, `500 ms`, or `1 s`).
- **Requirements:** Filter to `All`, `With Requirements`, or `Without Requirements`.
- **Color Scheme:** Color commands `By Mechanism` (single-mechanism commands receive a consistent color per mechanism, while commands with zero or multiple requirements use a neutral color), `By Depth`, or `By Run Order`.
- **Show Borders:** Toggle borders around command blocks (`Yes` or `No`).
- **Default Commands:** `Show` or `Hide` default commands (hiding also excludes descendants of default commands).

To publish scheduler data, log `Scheduler.getDefault()` periodically as a protobuf:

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

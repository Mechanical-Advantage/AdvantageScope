# 🧭 App Navigation {#app-navigation}

The screenshot below shows the important elements of the main AdvantageScope window. The exact appearance differs between operating systems.

<img src="/img/overview/navigation/navigation-1.webp" alt="Navigation diagram" />

- The red section is the [sidebar](#sidebar), which lists available fields.
- The brown section is the [tab bar](#tab-bar), which controls the app and is used for switching between views.
- The blue section is the [viewer pane](#viewer-pane), which displays data.
- The green section is the [control pane](#control-pane), which is used to adjust the visualization.

:::tip
To view multiple log files simultaneously, click `File` > `New Window`.
:::

## Sidebar {#sidebar}

To the left is the sidebar with the list of available tables and fields. Selectable fields are shown in _italics_ and built-in tables (from WPILib or AdvantageKit) are <u>underlined</u>. Click the arrow to expand nested tables. **Drag a single field** to select it or **hold cmd/ctrl** to select a collection of fields by clicking each one. Start dragging the collection of fields to finish the selection.

To search for a field, begin typing in the search box. A dropdown of fields will display, then the selected field will be highlighted in the sidebar and scrolled into view.

Right-click any field or table in the sidebar to copy its name or full path to the clipboard. When a field or table has related counterparts across AdvantageKit (`RealOutputs` / `ReplayOutputs`), Hoot Replay (`hoot_replay/`), or [merged logs](/overview/log-files#adding-new-logs) (`Log1`, `Log2`, etc.), the context menu also includes options to **Jump to Related** or **Select All Related** so you can drag them together.

:::info
Click and drag on the right edge to resize or hide the sidebar. Double-click to toggle the sidebar visibility.
:::

## Tab Bar {#tab-bar}

Use the tab bar to switch between different views. This documentation is available at any time by clicking the 📖 icon to the left. To export the current tab layout (and associated settings), click `File` > `Export Layout...` To import a layout from a file, click `File` > `Import Layout...`

:::info
Tabs can be rearranged by clicking and dragging, or renamed by right-clicking and selecting `Rename...`
:::

The navigation buttons on the top manage the tabs and control playback.

- **Plus Button**: Opens a dropdown menu to create a new tab.
- **Window Button:** Creates a new pop-out window with the current tab. This feature can be used to view data from multiple tabs simultaneously.
- **X Button:** Closes the current tab.
- **Play Button:** Start and stop real-time playback. _Right-click to change playback speed or enable looping._

## Viewer Pane {#viewer-pane}

The viewer pane is where data is presented for each tab type. Check the tab reference documentation for details on the viewer pane for each tab. This view can be moved to a separate window by clicking the pop-out button in the tab bar.

## Control Pane {#control-pane}

The control pane is used to select fields for visualization and manage other options. Check the tab reference documentation for details on the options available for each tab.

Right-click any item in a source list (or click its colored icon) to customize its appearance, **Show in Sidebar**, **Replace with Related**, or **Add Related** fields from replay or merged logs.

:::info
Click and drag on the top edge to resize or hide the control pane. Double-click to toggle the control pane visibility.
:::

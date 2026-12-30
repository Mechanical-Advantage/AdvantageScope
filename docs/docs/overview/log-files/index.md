# 📂 Log Files {#log-files}

## Supported Formats {#supported-formats}

- **WPILOG (.wpilog)** - Produced by WPILib's [built-in data logging](https://docs.wpilib.org/en/stable/docs/software/telemetry/datalog.html), AdvantageKit, and the *FIRST*® Driver Station. [Universal logging](/more-features/universal-logging) can be used to capture external logs (e.g. vendor logs) to a WPILOG file.
- **Hoot (.hoot)** - Produced by CTRE's Phoenix 6 [signal logger](https://pro.docs.ctr-electronics.com/en/latest/docs/api-reference/api-usage/signal-logging.html).
- **REVLOG (.revlog)** - Produced by REV Robotics' [`StatusLogger`](https://codedocs.revrobotics.com/java/com/revrobotics/util/statuslogger).
- **Road Runner (.log)** - Produced by the [Road Runner](https://github.com/acmerobotics/road-runner) library for _FIRST_ Tech Challenge.
- **CSV (.csv)** - Comma separated values, matching the format [exported](/overview/log-files/export) by AdvantageScope in the "CSV (Table)" or "CSV (List)" modes. See [here](#csv-formatting) for details.
- **NI Driver Station logs (.dslog and .dsevents)** - Legacy, produced by the NI [FRC Driver Station](https://docs.wpilib.org/en/2026/docs/software/driverstation/driver-station.html) (2010-2026). AdvantageScope automatically searches for the corresponding log file when opening either log type.
- **RLOG (.rlog)** - Legacy, produced by AdvantageKit 2022.

:::info
Hoot log files can only be opened after agreeing to CTRE's [end user license agreement](https://raw.githubusercontent.com/CrossTheRoadElec/Phoenix-Releases/refs/heads/master/CTRE_LICENSE.txt). AdvantageScope displays a prompt to confirm agreement to these terms when opening a Hoot log file for the first time.
:::

## Opening Logs {#opening-logs}

In the menu bar, click `File` > `Open Log(s)...`, then choose one or more log files from the local disk. Dragging a log file from the system file browser to the AdvantageScope icon or window also causes it to open.

:::info
If multiple files are opened simultaneously, the timestamps will be aligned automatically. This enables easy comparison of log files from multiple sources. See the [Timestamps](/more-features/timestamps) page for details on timestamp display options.
:::

<img src="/img/overview/log-files/open-file-1.webp" alt="Opening a saved log" />

## Adding New Logs {#adding-new-logs}

After opening a log file, additional logs can be easily added to the visualization. Timestamps will be realigned automatically to synchronize with existing data.

In the menu bar, click `File` > `Add New Log(s)...`, then choose one or more log files to add to the current visualization. The fields from each log will be recorded under tables named `Log0`, `Log1`, etc.

:::tip
To quickly compare matching fields across merged logs (or replay logs), right-click a field in the [sidebar](/overview/navigation#sidebar) or a [source list](/overview/navigation#control-pane) to jump between, select, replace, or add its related counterparts.
:::

## Driver Station Layout {#driver-station-layout}

AdvantageScope includes a built-in layout designed for viewing logs and live data from the _FIRST_ Driver Station, with pre-configured tabs for overview metrics, console output, power, communication, system resources, CAN bus utilization, joysticks, and statistics. See the [_FIRST_ Driver Station](/more-features/driver-station) page for a full breakdown of each tab.

When connecting live to the _FIRST_ Driver Station or opening a WPILOG file it generated on desktop, AdvantageScope prompts to use a separate window with the Driver Station layout. Any window can also be switched to this layout manually by clicking `File` > `Reset to DS Layout`. In [AdvantageScope Lite](/more-features/advantagescope-lite) for the _FIRST_ Driver Station, this layout is used by default (and can be restored by clicking `Tabs` > `Reset to Default Layout`).

## Downloading From the Robot {#downloading-from-the-robot}

<details>
<summary>Configuration</summary>

Open the preferences window by clicking `App` > `Show Preferences...` (Windows/Linux) or `AdvantageScope` > `Settings...` (macOS). Update the robot address and log folder.

<img src="/img/prefs_en-US.webp" alt="Diagram of preferences" height="450" />
</details>

Click `File` > `Download Logs...` to open the download window. Log downloading is supported on Systemcore and the roboRIO. Once connected to the robot, available logs are shown with the newest at the top, and match logs are highlighted. Hover over or select a log to preview its parsed timestamp, event, and match details in the footer bar, or select multiple logs to view the total count and size.

Select one or more log files or folders to download (shift-click to select a range, **cmd/ctrl + A** to select all, or **cmd/ctrl + shift + A** to select all match logs). Then click the ↓ symbol (or press **Enter**) and select a save location.

:::tip
When downloading multiple files, AdvantageScope skips any that already exist in the destination folder.
:::

<img src="/img/overview/log-files/open-file-2.webp" alt="Downloading log files" height="450" />

## CSV Formatting {#csv-formatting}

CSV column names must be either "Timestamp, Key, Value" or "Timestamp, (Key), (Key), etc". Timestamp values are in seconds. The list below shows the expected format of common value types. Note that exporting and reimporting log data as a CSV is _lossy_, since CSV does not support complex field types.

- **Booleans:** `true` or `false`
- **Strings:** `"(value)"`
  - Example: `"Hello world"`
- **Arrays:** `[(value); (value); (value)]`
  - Example: `[1; 2; 3]`
- **Bytes:** hexadecimal, separated by `-`
  - Example: `4d-41-36-33-32-38`

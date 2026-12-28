// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import ScrollSensor from "../../hub/ScrollSensor";
import { isolateValue } from "../bidi";
import { ensureThemeContrast, getTextColor, PastelColors, PastelColors_Dark } from "../Colors";
import LineGraphFilter from "../LineGraphFilter";
import { SelectionMode } from "../Selection";
import { Units } from "../units";
import {
  calcAxisFractionDigits,
  calcAxisStepSize,
  clampValue,
  cleanFloat,
  formatNumber,
  isDarkTheme,
  scaleValue,
  shiftColor,
  upperBound,
  ValueScaler
} from "../util";
import TabRenderer from "./TabRenderer";

export default class LineGraphRenderer implements TabRenderer {
  private Y_STEP_TARGET_PX = 50;
  private X_STEP_TARGET_PX = 100;
  private MAX_DECIMAL_VALUE = 1e9; // After this, stop trying to display fractional values

  private ROOT: HTMLElement;
  private CANVAS: HTMLCanvasElement;
  private SCROLL_OVERLAY: HTMLElement;
  private HELP_OVERLAY: HTMLElement;

  private hasController: boolean;
  private isFadingOut = false;
  private zoomInAccumulator = 0;
  private scrollSensor: ScrollSensor;
  private lastRenderState = "";
  private mouseDownX = 0;
  private grabZoomActive = false;
  private grabZoomStartTime = 0;
  private lastCursorX: number | null = null;
  private lastCursorY: number | null = null;
  private lastHoveredTime: number | null = null;
  private lastCursorInRect = false;
  private didClearHoveredTime = false;
  // Reusable per-Y-pixel generation buffer for O(1) column deduplication in "points" mode
  private pointYGenBuffer = new Int32Array(0);
  private pointYGenCounter = 0;
  private lastGraphLeft = 0;
  private lastGraphWidth = 0;
  private lastTimeRange: [number, number] | null = null;

  constructor(root: HTMLElement, hasController: boolean) {
    this.hasController = hasController;
    this.ROOT = root;
    this.CANVAS = root.getElementsByClassName("line-graph-canvas")[0] as HTMLCanvasElement;
    this.SCROLL_OVERLAY = root.getElementsByClassName("line-graph-scroll")[0] as HTMLCanvasElement;

    // Hover handling
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      if (this.ROOT.hidden || !this.grabZoomActive) return;
      this.lastCursorX = event.clientX - this.ROOT.getBoundingClientRect().x;
    });
    this.SCROLL_OVERLAY.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      this.lastCursorX = event.clientX - this.ROOT.getBoundingClientRect().x;
      this.lastCursorY = event.clientY - this.ROOT.getBoundingClientRect().y;
      this.lastCursorInRect = true;
    });
    this.SCROLL_OVERLAY.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "touch") return;
      this.lastCursorX = null;
      this.lastCursorY = null;
      this.lastCursorInRect = false;
      window.selection.setHoveredTime(null);
    });

    // Selection handling
    this.SCROLL_OVERLAY.addEventListener("pointerdown", (event) => {
      this.mouseDownX = event.clientX - this.SCROLL_OVERLAY.getBoundingClientRect().x;
      if (event.pointerType === "touch") {
        this.lastCursorX = null;
        this.lastCursorY = null;
        this.lastCursorInRect = false;
        this.lastHoveredTime = null;
        window.selection.setHoveredTime(null);
        return;
      }
      if (event.shiftKey && this.lastHoveredTime !== null) {
        this.grabZoomActive = true;
        this.grabZoomStartTime = this.lastHoveredTime;
      }
    });
    window.addEventListener("mousemove", () => {
      if (this.ROOT.hidden) return;
      if (this.grabZoomActive && this.lastHoveredTime !== null) {
        window.selection.setGrabZoomRange([this.grabZoomStartTime, this.lastHoveredTime]);
      }
    });
    window.addEventListener("mouseup", () => {
      if (this.ROOT.hidden) return;
      if (this.grabZoomActive) {
        window.selection.finishGrabZoom();
        this.grabZoomActive = false;
        if (!this.lastCursorInRect) {
          this.lastCursorX = null;
          window.selection.setHoveredTime(null);
        }
      }
    });
    this.SCROLL_OVERLAY.addEventListener("click", (event) => {
      let clickX = event.clientX - this.SCROLL_OVERLAY.getBoundingClientRect().x;
      if (Math.abs(clickX - this.mouseDownX) <= 8) {
        let hoveredTime = this.lastHoveredTime;
        if (hoveredTime !== null) {
          window.selection.setSelectedTime(hoveredTime);
        } else if (this.lastTimeRange !== null && this.lastGraphWidth > 0) {
          let graphClickX = event.clientX - this.ROOT.getBoundingClientRect().x;
          if (graphClickX >= this.lastGraphLeft && graphClickX <= this.lastGraphLeft + this.lastGraphWidth) {
            let selectedTime = scaleValue(
              graphClickX,
              [this.lastGraphLeft, this.lastGraphLeft + this.lastGraphWidth],
              this.lastTimeRange
            );
            window.selection.setSelectedTime(selectedTime);
          }
        }
      }
    });
    this.SCROLL_OVERLAY.addEventListener("contextmenu", () => {
      window.selection.goIdle();
    });

    this.HELP_OVERLAY = root.getElementsByClassName("line-graph-help")[0] as HTMLElement;

    // Scroll handling
    this.scrollSensor = new ScrollSensor(
      this.SCROLL_OVERLAY,
      (dx: number, dy: number, isPan: boolean, cursorX: number, _cursorY: number) => {
        if (root.hidden) return;
        let zoomCenterPercent: number | null = null;
        if (this.lastCursorX === null && this.lastGraphWidth > 0) {
          let graphCursorX =
            cursorX + this.SCROLL_OVERLAY.getBoundingClientRect().x - this.ROOT.getBoundingClientRect().x;
          zoomCenterPercent = clampValue((graphCursorX - this.lastGraphLeft) / this.lastGraphWidth, 0, 1);
        }
        window.selection.applyTimelineScroll(dx, isPan ? 0 : dy, this.SCROLL_OVERLAY.clientWidth, zoomCenterPercent);

        if (window.preferences && !window.preferences.hasScrolledLineGraph && !this.isFadingOut) {
          if (dy < 0) {
            this.zoomInAccumulator += dy;
            if (this.zoomInAccumulator <= -200) {
              this.isFadingOut = true;
              this.HELP_OVERLAY.classList.add("fading-out");
              setTimeout(() => {
                window.sendMainMessage("update-preferences", { hasScrolledLineGraph: true });
              }, 1000);
            }
          }
        }
      }
    );
  }

  getAspectRatio(): number | null {
    return null;
  }

  private getAxisValueText(
    value: number,
    stepSize: number,
    units: Units.UnitConfig | null,
    filter: LineGraphFilter
  ): string {
    let fractionDigits = calcAxisFractionDigits(stepSize);
    let valueClean =
      Math.abs(value) < this.MAX_DECIMAL_VALUE ? Number(value.toFixed(fractionDigits)) : Math.round(value);
    if (valueClean === 0) valueClean = 0; // Normalize -0 to 0
    let output = valueClean.toLocaleString(undefined, {
      useGrouping: false,
      maximumFractionDigits: fractionDigits
    });
    if (units !== null) {
      let unitKey = Object.keys(Units.ALL_UNITS).find((k) => Units.ALL_UNITS[k] === units) ?? null;
      if (unitKey !== null) {
        let filteredKey = Units.getFilteredUnitKey(unitKey, filter);
        return isolateValue(t(`units.values.${filteredKey}`, { value: output, count: value }));
      }
    }
    return isolateValue(output);
  }

  render(command: LineGraphRendererCommand): void {
    this.scrollSensor.periodic();

    // Update help overlay
    if (this.HELP_OVERLAY) {
      const hasScrolled = window.preferences?.hasScrolledLineGraph ?? false;
      this.HELP_OVERLAY.style.display = hasScrolled ? "none" : "flex";
      if (hasScrolled) {
        this.isFadingOut = false;
        this.zoomInAccumulator = 0;
        this.HELP_OVERLAY.classList.remove("fading-out");
      }
    }

    // Initial setup and scaling
    const timeRange = command.timeRange;
    const devicePixelRatio = window.devicePixelRatio;
    let context = this.CANVAS.getContext("2d") as CanvasRenderingContext2D;
    let width = this.CANVAS.clientWidth;
    let height = this.CANVAS.clientHeight;
    let light = !isDarkTheme();

    // Exit if render state unchanged
    let renderState: any[] = [
      width,
      height,
      light,
      devicePixelRatio,
      command.timeRange,
      command.selectionMode,
      command.selectedTime,
      command.hoveredTime,
      command.grabZoomRange,
      command.leftRange,
      command.rightRange,
      command.showLeftAxis,
      command.showRightAxis,
      command.leftUnits,
      command.rightUnits,
      command.priorityAxis,
      this.lastCursorX,
      command.discreteFields.some((field) => field.type === "states") ? this.lastCursorY : null,
      window.preferences?.timestamps,
      command.displayOffset,
      command.leftFields.map((field) => [field.values.length, field.color, field.type, field.size]),
      command.discreteFields.map((field) => [
        field.timestamps.length,
        field.changeTimestamps?.length ?? 0,
        field.values.length,
        field.color,
        field.type,
        field.toggleReference,
        field.name,
        field.fullRange,
        field.isLastActive,
        field.colorMap ? field.values : null // Specific values affect color-mapped fields so serialize full state
      ]),
      command.rightFields.map((field) => [field.values.length, field.color, field.type, field.size]),
      command.alerts.map((row) => row.map((alert) => [alert.type, alert.text, alert.range])),
      command.commands.map((cmd) => [
        cmd.id,
        cmd.parentId,
        cmd.name,
        cmd.range,
        cmd.row,
        cmd.height,
        cmd.level,
        cmd.colorIndex,
        cmd.showBorders
      ]),
      command.commandRowCount
    ];
    let renderStateString = JSON.stringify(renderState);
    if (renderStateString === this.lastRenderState) {
      return;
    }
    this.lastRenderState = renderStateString;

    // Apply setup and scaling
    this.CANVAS.width = width * devicePixelRatio;
    this.CANVAS.height = height * devicePixelRatio;
    context.scale(devicePixelRatio, devicePixelRatio);
    context.clearRect(0, 0, width, height);
    context.font = "12px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont";

    // Calculate vertical layout (based on discrete fields)
    let graphTop = this.hasController ? 8 : 20;
    this.SCROLL_OVERLAY.style.top = graphTop.toString() + "px";
    let graphHeight = height - graphTop - 35;
    if (graphHeight < 1) graphHeight = 1;
    let discreteRowCount = command.discreteFields.length + command.alerts.length + command.commandRowCount;
    let graphHeightOpen = graphHeight - discreteRowCount * 20 - (discreteRowCount > 0 ? 5 : 0);
    if (graphHeightOpen < 1) graphHeightOpen = 1;

    // Calculate Y step sizes
    let leftStepSize = calcAxisStepSize(command.leftRange, graphHeightOpen, this.Y_STEP_TARGET_PX);
    let rightStepSize = calcAxisStepSize(command.rightRange, graphHeightOpen, this.Y_STEP_TARGET_PX);

    // Calculate horizontal layout
    let getTextWidth = (
      range: [number, number],
      stepSize: number,
      units: Units.UnitConfig | null,
      filter: LineGraphFilter
    ): number => {
      let length = 0;
      let value = Math.floor(range[1] / stepSize) * stepSize;
      while (value > range[0]) {
        length = Math.max(length, context.measureText(this.getAxisValueText(value, stepSize, units, filter)).width);
        value -= stepSize;
      }
      return Math.ceil(length / 10) * 10;
    };
    let graphLeft =
      25 +
      (command.showLeftAxis ? getTextWidth(command.leftRange, leftStepSize, command.leftUnits, command.leftFilter) : 0);
    let graphRight =
      25 +
      (command.showRightAxis
        ? getTextWidth(command.rightRange, rightStepSize, command.rightUnits, command.rightFilter)
        : 0);
    let graphWidth = width - graphLeft - graphRight;
    if (graphWidth < 1) graphWidth = 1;

    // Calculate X step size
    let displayOffset = command.displayOffset;
    let displayTimeRange: [number, number] = [
      command.timeRange[0] + displayOffset,
      command.timeRange[1] + displayOffset
    ];
    let maxTime = Math.max(Math.abs(displayTimeRange[0]), Math.abs(displayTimeRange[1]));
    let intDigits = maxTime > 0 ? Math.log10(maxTime) + 1 : 1;
    let timeSpan = displayTimeRange[1] - displayTimeRange[0];
    let decDigits = timeSpan < 1 && timeSpan > 0 ? -Math.log10(timeSpan) : 0;
    let extraDigits = Math.max(0, intDigits + decDigits - 3);
    let timeStepSize = calcAxisStepSize(displayTimeRange, graphWidth, this.X_STEP_TARGET_PX + extraDigits * 12);

    // Update scroll layout
    this.SCROLL_OVERLAY.style.left = graphLeft.toString() + "px";
    this.SCROLL_OVERLAY.style.right = graphRight.toString() + "px";

    // Render discrete data
    let discreteBorders: number[] = [];
    context.globalAlpha = 1;
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.lineWidth = 1;
    context.lineCap = "round";
    command.discreteFields.forEach((field, renderIndex) => {
      let topY = graphTop + graphHeight - 20 - renderIndex * 20;
      if (field.type === "samples") {
        discreteBorders = discreteBorders.concat(field.changeTimestamps ?? field.timestamps);
        this.drawDiscreteSamples(context, field, timeRange, graphLeft, graphWidth, topY, devicePixelRatio);
        return;
      }
      if (field.type === "states") {
        discreteBorders = discreteBorders.concat(field.timestamps);
        this.drawDiscreteStates(context, field, timeRange, graphLeft, graphWidth, topY);
        return;
      }

      context.beginPath();
      let toggle = field.toggleReference;
      let skippedSamples = 0;
      discreteBorders = discreteBorders.concat(field.timestamps);
      for (let i = 0; i < field.timestamps.length; i++) {
        i += skippedSamples;
        if (i >= field.timestamps.length) break;

        let startX = scaleValue(field.timestamps[i], timeRange, [graphLeft, graphLeft + graphWidth]);
        let endX: number;
        skippedSamples = 0;
        while (
          (endX = scaleValue(field.timestamps[i + skippedSamples + 1], timeRange, [
            graphLeft,
            graphLeft + graphWidth
          ])) -
            startX <
            1 / devicePixelRatio &&
          i + skippedSamples + 1 < field.timestamps.length
        ) {
          skippedSamples++;
          toggle = !toggle;
        }
        if (i + skippedSamples === field.timestamps.length - 1) {
          endX = graphLeft + graphWidth;
        }
        if (endX > graphLeft + graphWidth) endX = graphLeft + graphWidth;

        // Draw shape
        toggle = !toggle;
        if (field.type === "stripes") {
          let baseColor =
            field.colorMap && field.colorMap[field.values[i + skippedSamples]]
              ? field.colorMap[field.values[i + skippedSamples]]
              : field.color;
          context.fillStyle = field.colorMap
            ? baseColor
            : toggle
              ? shiftColor(baseColor, -30)
              : shiftColor(baseColor, 30);
          context.fillRect(startX, topY, endX - startX, 15);
        } else {
          let startY = toggle ? topY + 15 : topY;
          let endY = toggle ? topY : topY + 15;
          context.moveTo(startX, startY);
          context.lineTo(startX, endY);
          context.lineTo(endX, endY);
        }

        // Draw text
        let adjustedStartX = startX < graphLeft ? graphLeft : startX;
        if (endX - adjustedStartX > 10) {
          let baseColor =
            field.colorMap && field.colorMap[field.values[i + skippedSamples]]
              ? field.colorMap[field.values[i + skippedSamples]]
              : field.color;
          if (field.type === "stripes") {
            context.fillStyle = field.colorMap
              ? shiftColor(baseColor, light ? -130 : 130)
              : toggle
                ? shiftColor(baseColor, 130)
                : shiftColor(baseColor, -130);
          } else {
            context.fillStyle = baseColor;
          }
          context.fillText(
            field.values[i + skippedSamples],
            adjustedStartX + 5,
            topY + 15 / 2,
            endX - adjustedStartX - 10
          );
        }
      }
      if (field.type === "graph") {
        context.strokeStyle = field.color;
        context.stroke();
      }
    });

    // Render alerts
    command.alerts.forEach((alertsRow, rowIndex) => {
      let topY = graphTop + graphHeight - 20 - (command.discreteFields.length + rowIndex) * 20;
      alertsRow.forEach((alert) => {
        let startX = scaleValue(alert.range[0], timeRange, [graphLeft, graphLeft + graphWidth]);
        let endX = scaleValue(alert.range[1], timeRange, [graphLeft, graphLeft + graphWidth]);

        // Draw shape
        let baseColor = "#ffffff";
        let textColor = "#000000";
        switch (alert.type) {
          case "error":
            baseColor = ensureThemeContrast("#ff0000");
            textColor = "#ffeeee";
            break;
          case "warning":
            baseColor = ensureThemeContrast("#ffaa00");
            textColor = "#331100";
            break;
          case "info":
            baseColor = ensureThemeContrast("#0000ff");
            textColor = "#eeeeff";
            break;
        }
        context.fillStyle = baseColor;
        context.fillRect(startX, topY, endX - startX, 15);

        // Draw text
        let adjustedStartX = startX < graphLeft ? graphLeft : startX;
        if (endX - adjustedStartX > 10) {
          context.fillStyle = textColor;
          context.fillText(alert.text, adjustedStartX + 5, topY + 15 / 2, endX - adjustedStartX - 10);
        }
      });
    });

    // Render commands
    // In Commands v3, nested commands can never outlive their parent (and transitively, their root command).
    // Therefore, every command tree fits strictly within the 2D bounding box of its root command:
    // - Horizontally: bounded by [root.startTime, root.endTime].
    // - Vertically: spanning from the top row downward across all descendant rows (height = 1 + descendantRows).
    //
    // LineGraphRenderer exploits this invariant:
    // Commands are rendered in level order (root commands first at level 0, followed by nested children)
    // so the root command establishes the base rectangular background for the entire tree, and nested
    // child commands draw on top, at their respective rows with horizontal indentation.
    // Unlike alerts and generic discrete data, only root commands have a 5px gap between them, while inner commands
    // have no gap between them. This lets us visually group inner commands while keeping different compositions
    // distinct from one another.
    const sortedCommands = [...command.commands].sort((a, b) => a.level - b.level);
    const commandMap = new Map<number, LineGraphRendererCommand_Command>();
    command.commands.forEach((cmd) => {
      commandMap.set(cmd.id, cmd);
    });

    const rootCommands = command.commands.filter((cmd) => cmd.level === 0);
    rootCommands.sort((a, b) => a.row - b.row);

    const rootStackLevels = new Map<number, number>();
    rootCommands.forEach((root) => {
      let maxBelowLevel = -1;
      rootCommands.forEach((other) => {
        if (other.id !== root.id && other.row < root.row) {
          if (other.range[0] < root.range[1] && other.range[1] > root.range[0]) {
            let otherLevel = rootStackLevels.get(other.id) ?? 0;
            if (otherLevel > maxBelowLevel) {
              maxBelowLevel = otherLevel;
            }
          }
        }
      });
      rootStackLevels.set(root.id, maxBelowLevel + 1);
    });

    let discreteBaseCount = command.discreteFields.length + command.alerts.length;
    let commandBaseY = graphTop + graphHeight - 5 - discreteBaseCount * 20;

    sortedCommands.forEach((cmd) => {
      discreteBorders.push(cmd.range[0], cmd.range[1]);

      let rootCmd = cmd;
      while (rootCmd.parentId !== undefined && commandMap.has(rootCmd.parentId)) {
        rootCmd = commandMap.get(rootCmd.parentId)!;
      }

      let heightBelow = rootCmd.row - rootCmd.height + 1;
      let stacksBelow = rootStackLevels.get(rootCmd.id) ?? 0;
      let rootYIndex = rootCmd.height * 15 + heightBelow * 15 + stacksBelow * 5;
      let rootTopY = commandBaseY - rootYIndex;
      let topY = rootTopY + (rootCmd.row - cmd.row) * 15;
      let boxHeight = cmd.height * 15;

      let startX = scaleValue(cmd.range[0], timeRange, [graphLeft, graphLeft + graphWidth]);
      let endX = scaleValue(cmd.range[1], timeRange, [graphLeft, graphLeft + graphWidth]);
      if (endX - startX < 1) {
        // Ensure positive width if the indentation would cause the start to be after the end
        endX = startX + 1;
      }

      let color;
      let textColor;

      if (cmd.colorIndex === null) {
        color = light ? "#eee" : "#444";
        textColor = light ? "#222" : "#eee";
      } else {
        let colorPalette = light ? PastelColors : PastelColors_Dark;
        color = colorPalette[cmd.colorIndex % colorPalette.length];
        textColor = shiftColor(color, light ? -130 : 130);
      }

      // Draw shape
      context.fillStyle = color;
      context.fillRect(startX, topY, endX - startX, boxHeight);

      // Draw bounding box around commands to distinguish them from each other and from their parents
      if (cmd.showBorders) {
        context.strokeStyle = light ? "#222" : "#111";
        context.lineWidth = 1;
        context.strokeRect(startX, topY, endX - startX, boxHeight);
      }

      // Draw text label
      let indent = (cmd.level ?? 0) * 2;
      let adjustedStartX = startX < graphLeft ? graphLeft : startX;
      let adjustedEndX = endX > graphLeft + graphWidth ? graphLeft + graphWidth : endX;
      if (adjustedEndX - adjustedStartX > 10 + indent) {
        context.fillStyle = textColor;
        context.fillText(
          formatCommandLineGraphLabel(cmd.name, cmd.requirements),
          adjustedStartX + 5 + indent,
          topY + 15 / 2,
          adjustedEndX - adjustedStartX - 10 - indent
        );
      }
    });

    // Render continuous data
    const xScaler = new ValueScaler(timeRange, [graphLeft, graphLeft + graphWidth]);
    let drawNumericFields = (fields: LineGraphRendererCommand_NumericField[], yRange: [number, number]) => {
      const yScaler = new ValueScaler(yRange, [graphTop + graphHeightOpen, graphTop]);
      fields.forEach((field) => {
        context.strokeStyle = field.color;
        context.fillStyle = field.color;
        context.lineCap = "round";
        switch (field.size) {
          case "normal":
            context.lineWidth = 1;
            break;
          case "bold":
            context.lineWidth = 3;
            break;
          case "verybold":
            context.lineWidth = 6;
            break;
        }

        switch (field.type) {
          case "stepped":
            this.drawSteppedLine(context, field, xScaler, yScaler, graphLeft, graphWidth, devicePixelRatio);
            break;
          case "smooth":
            this.drawSmoothLine(context, field, xScaler, yScaler, devicePixelRatio);
            break;
          case "points":
            this.drawPoints(
              context,
              field,
              xScaler,
              yScaler,
              graphLeft,
              graphWidth,
              graphTop,
              graphHeightOpen,
              devicePixelRatio
            );
            break;
        }
      });
    };
    if (command.priorityAxis === "left") {
      drawNumericFields(command.rightFields, command.rightRange);
      drawNumericFields(command.leftFields, command.leftRange);
    } else {
      drawNumericFields(command.leftFields, command.leftRange);
      drawNumericFields(command.rightFields, command.rightRange);
    }

    // Update hovered time based on graph layout
    this.lastGraphLeft = graphLeft;
    this.lastGraphWidth = graphWidth;
    this.lastTimeRange = command.timeRange;
    if (this.lastCursorX === null || this.lastCursorX < graphLeft || this.lastCursorX > graphLeft + graphWidth) {
      if (!this.didClearHoveredTime) {
        window.selection.setHoveredTime(null);
        this.didClearHoveredTime = true;
      }
    } else {
      let hoveredTime = scaleValue(this.lastCursorX, [graphLeft, graphLeft + graphWidth], command.timeRange);
      let nearestDiscreteBorder = discreteBorders.reduce((prev, border) => {
        if (Math.abs(hoveredTime - border) < Math.abs(hoveredTime - prev)) {
          return border;
        } else {
          return prev;
        }
      }, Infinity);
      if (isFinite(nearestDiscreteBorder)) {
        let nearestDiscreteBorderX = scaleValue(nearestDiscreteBorder, command.timeRange, [
          graphLeft,
          graphLeft + graphWidth
        ]);
        if (Math.abs(nearestDiscreteBorderX - this.lastCursorX) < 5) {
          hoveredTime = nearestDiscreteBorder;
        }
      }
      window.selection.setHoveredTime(hoveredTime);
      this.didClearHoveredTime = false;
      command.hoveredTime = hoveredTime;
    }

    // Draw grab zoom range
    if (command.grabZoomRange !== null) {
      let startX = scaleValue(command.grabZoomRange[0], command.timeRange, [graphLeft, graphLeft + graphWidth]);
      let endX = scaleValue(command.grabZoomRange[1], command.timeRange, [graphLeft, graphLeft + graphWidth]);

      context.globalAlpha = 0.25;
      context.fillStyle = "yellow";
      context.fillRect(startX, graphTop, endX - startX, graphHeight);
      context.globalAlpha = 1;
    }

    // Use similar logic as main axes but with an extra decimal point of precision to format the popup timestamps
    let isStartAt0 = window.preferences?.timestamps !== "original";
    let formatMarkedTimestampText = (time: number, isDelta: boolean = false): string => {
      let displayTime = isDelta ? time : time + displayOffset;
      let fractionDigits = Math.max(0, -Math.floor(Math.log10(timeStepSize / 10)));
      let formattedValue = formatNumber(displayTime, fractionDigits);
      if (isStartAt0 && !isDelta) {
        formattedValue = t("units.relativeValue", { value: formattedValue });
      }
      return isolateValue(
        t("units.values.seconds", {
          value: formattedValue,
          count: displayTime
        })
      );
    };

    // Write formatted timestamp popups to graph view
    let writeCenteredTime = (text: string, x: number, alpha: number, drawRect: boolean) => {
      context.globalAlpha = alpha;
      context.strokeStyle = light ? "#222" : "#eee";
      context.fillStyle = light ? "#222" : "#eee";
      let textSize = context.measureText(text);
      context.clearRect(
        x - textSize.actualBoundingBoxLeft - 5,
        graphTop,
        textSize.width + 10,
        textSize.actualBoundingBoxDescent + 10
      );
      if (drawRect) {
        context.strokeRect(
          x - textSize.actualBoundingBoxLeft - 5,
          graphTop,
          textSize.width + 10,
          textSize.actualBoundingBoxDescent + 10
        );
      }

      context.fillText(text, x, graphTop + 5);
      context.globalAlpha = 1;
    };

    // Draw a vertical dotted line at the time
    let markTime = (time: number, alpha: number) => {
      if (time >= timeRange[0] && time <= timeRange[1]) {
        context.globalAlpha = alpha;
        context.lineWidth = 1;
        context.setLineDash([5, 5]);
        context.strokeStyle = light ? "#222" : "#eee";
        context.fillStyle = light ? "#222" : "#eee";

        let x = scaleValue(time, timeRange, [graphLeft, graphLeft + graphWidth]);
        context.beginPath();
        context.moveTo(x, graphTop);
        context.lineTo(x, graphTop + graphHeight);
        context.stroke();
        context.setLineDash([]);
        context.globalAlpha = 1;
      }
    };

    // Render selected times
    context.textBaseline = "top";
    context.textAlign = "center";
    let selectedX =
      command.selectedTime === null
        ? null
        : scaleValue(command.selectedTime, timeRange, [graphLeft, graphLeft + graphWidth]);
    let hoveredX =
      command.hoveredTime === null
        ? null
        : scaleValue(command.hoveredTime, timeRange, [graphLeft, graphLeft + graphWidth]);
    let selectedText = command.selectedTime === null ? null : formatMarkedTimestampText(command.selectedTime);
    let hoveredText = command.hoveredTime === null ? null : formatMarkedTimestampText(command.hoveredTime);
    if (command.hoveredTime !== null) markTime(command.hoveredTime!, 0.35);
    if (command.selectionMode === SelectionMode.Static || command.selectionMode === SelectionMode.Playback) {
      // There is a valid selected time
      command.selectedTime = command.selectedTime as number;
      selectedX = selectedX as number;
      selectedText = selectedText as string;
      markTime(command.selectedTime!, 1);
      if (command.hoveredTime !== null && command.hoveredTime !== command.selectedTime) {
        // Write both selected and hovered time, figure out layout
        command.hoveredTime = command.hoveredTime as number;
        hoveredX = hoveredX as number;
        hoveredText = hoveredText as string;

        let deltaText = t("units.deltaValue", {
          value: formatMarkedTimestampText(command.hoveredTime - command.selectedTime, true)
        });
        let xSpace = clampValue(selectedX, graphLeft, graphLeft + graphWidth) - hoveredX;
        let textHalfWidths =
          (context.measureText(selectedText).width + 10) / 2 + (context.measureText(hoveredText).width + 10) / 2 + 4;
        let deltaTextMetrics = context.measureText(deltaText);
        let deltaWidth = deltaTextMetrics.width + 10 + 4;
        let offsetAmount = textHalfWidths - Math.abs(xSpace);
        let doesDeltaFit = deltaWidth <= Math.abs(xSpace);
        if (doesDeltaFit) {
          // Enough space for delta text
          offsetAmount = textHalfWidths + deltaWidth - Math.abs(xSpace);

          // Draw connecting line between two cursors, overlapping parts will be automatically cleared
          let centerY = (deltaTextMetrics.actualBoundingBoxDescent + 10) / 2 + graphTop;
          context.globalAlpha = 0.35;
          context.lineWidth = 1;
          context.setLineDash([]);
          context.strokeStyle = light ? "#222" : "#eee";
          context.beginPath();
          context.moveTo(selectedX, centerY);
          context.lineTo(hoveredX, centerY);
          context.stroke();
          context.globalAlpha = 1;

          // Draw delta text
          let deltaX = (selectedX + hoveredX) / 2;
          if (command.selectedTime < timeRange[0]) {
            deltaX = Math.max(deltaX, graphLeft + deltaWidth / 2 - 2);
          } else if (command.selectedTime > timeRange[1]) {
            deltaX = Math.min(deltaX, graphLeft + graphWidth - deltaWidth / 2 + 2);
          }
          writeCenteredTime(deltaText, deltaX, 0.35, false);
        }
        if (offsetAmount > 0) {
          selectedX = selectedX + (offsetAmount / 2) * (selectedX < hoveredX ? -1 : 1);
          hoveredX = hoveredX - (offsetAmount / 2) * (selectedX < hoveredX ? -1 : 1);
        }
        writeCenteredTime(selectedText, selectedX, 1, true);
        writeCenteredTime(hoveredText, hoveredX, 0.35, true);
      } else {
        // No valid hovered time, only write selected time
        writeCenteredTime(selectedText, selectedX, 1, true);
      }
    } else if (command.hoveredTime !== null) {
      // No valid selected time, only write hovered time
      writeCenteredTime(hoveredText!, hoveredX!, 0.35, true);
    }
    this.lastHoveredTime = command.hoveredTime;

    // Show details for the state under the cursor
    if (command.hoveredTime !== null && this.lastCursorX !== null && this.lastCursorY !== null) {
      const hoveredRow = Math.floor((graphTop + graphHeight - this.lastCursorY) / 20);
      const field = command.discreteFields[hoveredRow];
      if (field?.type === "states" && field.fullRange !== undefined) {
        const index = upperBound(field.timestamps, command.hoveredTime) - 1;
        if (index >= 0 && field.timestamps[index] <= command.hoveredTime) {
          const start = index === 0 ? field.fullRange[0] : field.timestamps[index];
          const end = index === field.timestamps.length - 1 ? field.fullRange[1] : field.timestamps[index + 1];
          const isActive = index === field.timestamps.length - 1 && field.isLastActive;
          const formatTime = (time: number, isDuration: boolean) => {
            let value = formatNumber(isDuration ? time : time + displayOffset, 2);
            if (isStartAt0 && !isDuration) value = t("units.relativeValue", { value: value });
            return isolateValue(t("units.values.seconds", { value: value, count: time }));
          };
          const lines = [
            field.name ?? "",
            field.values[index],
            t(isActive ? "hub.lineGraph.stateTimeRangeActive" : "hub.lineGraph.stateTimeRange", {
              start: formatTime(start, false),
              end: formatTime(end, false)
            }),
            t("hub.lineGraph.stateDuration", { duration: formatTime(end - start, true) })
          ];
          const boxWidth = Math.max(...lines.map((line) => context.measureText(line).width)) + 16;
          const boxHeight = lines.length * 16 + 8;
          const boxX = clampValue(
            this.lastCursorX - boxWidth / 2,
            graphLeft + 5,
            Math.max(graphLeft + 5, graphLeft + graphWidth - boxWidth - 5)
          );
          const boxY = Math.max(graphTop + 5, graphTop + graphHeight - discreteRowCount * 20 - boxHeight - 5);
          context.globalAlpha = 1;
          context.lineWidth = 1;
          context.fillStyle = light ? "#fff" : "#222";
          context.strokeStyle = field.color;
          context.fillRect(boxX, boxY, boxWidth, boxHeight);
          context.strokeRect(boxX, boxY, boxWidth, boxHeight);
          context.fillStyle = light ? "#222" : "#eee";
          context.textAlign = "left";
          context.textBaseline = "middle";
          lines.forEach((line, i) => context.fillText(line, boxX + 8, boxY + 4 + 16 * i + 8));
        }
      }
    }

    // Clear overflow & draw graph outline
    context.lineWidth = 1;
    context.strokeStyle = light ? "#222" : "#eee";
    context.clearRect(0, 0, width, graphTop);
    context.clearRect(0, graphTop + graphHeight, width, height - graphTop - graphHeight);
    context.clearRect(0, graphTop, graphLeft, graphHeight);
    context.clearRect(graphLeft + graphWidth, graphTop, width - graphLeft - graphWidth, graphHeight);
    context.strokeRect(graphLeft, graphTop, graphWidth, graphHeight);

    // Render Y axes
    context.lineWidth = 1;
    context.strokeStyle = light ? "#222" : "#eee";
    context.fillStyle = light ? "#222" : "#eee";
    context.textBaseline = "middle";

    if (command.showLeftAxis) {
      context.textAlign = "right";
      let stepPos = Math.floor(command.leftRange[1] / leftStepSize) * leftStepSize;
      let iterCount = 0;
      while (iterCount++ < 100) {
        let y = scaleValue(stepPos, command.leftRange, [graphTop + graphHeightOpen, graphTop]);
        if (y > graphTop + graphHeight) break;

        context.globalAlpha = 1;
        if (Math.abs(stepPos) < this.MAX_DECIMAL_VALUE || stepPos % 1 === 0) {
          context.fillText(
            this.getAxisValueText(stepPos, leftStepSize, command.leftUnits, command.leftFilter),
            graphLeft - 15,
            y
          );
          context.beginPath();
          context.moveTo(graphLeft, y);
          context.lineTo(graphLeft - 5, y);
          context.stroke();
        }

        if (command.priorityAxis === "left") {
          context.globalAlpha = 0.1;
          context.beginPath();
          context.moveTo(graphLeft, y);
          context.lineTo(graphLeft + graphWidth, y);
          context.stroke();
        }

        stepPos -= leftStepSize;
      }
    }

    if (command.showRightAxis) {
      context.textAlign = "left";
      let stepPos = Math.floor(command.rightRange[1] / rightStepSize) * rightStepSize;
      let iterCount = 0;
      while (iterCount++ < 100) {
        let y = scaleValue(stepPos, command.rightRange, [graphTop + graphHeightOpen, graphTop]);
        if (y > graphTop + graphHeight) break;

        context.globalAlpha = 1;
        if (Math.abs(stepPos) < this.MAX_DECIMAL_VALUE || stepPos % 1 === 0) {
          context.fillText(
            this.getAxisValueText(stepPos, rightStepSize, command.rightUnits, command.rightFilter),
            graphLeft + graphWidth + 15,
            y
          );
          context.beginPath();
          context.moveTo(graphLeft + graphWidth, y);
          context.lineTo(graphLeft + graphWidth + 5, y);
          context.stroke();
        }

        if (command.priorityAxis === "right") {
          context.globalAlpha = 0.1;
          context.beginPath();
          context.moveTo(graphLeft, y);
          context.lineTo(graphLeft + graphWidth, y);
          context.stroke();
        }

        stepPos -= rightStepSize;
      }
    }

    // Render x axis
    context.textAlign = "center";
    let timeFractionDigits = calcAxisFractionDigits(timeStepSize);
    let stepPos = Math.ceil(cleanFloat(displayTimeRange[0] / timeStepSize)) * timeStepSize;
    let iterCount = 0;
    while (iterCount++ < 100) {
      let x = scaleValue(stepPos, displayTimeRange, [graphLeft, graphLeft + graphWidth]);

      // Clean up final x (scroll can cause rounding problems)
      if (x - graphLeft - graphWidth > 1) {
        break;
      } else if (x - graphLeft - graphWidth > 0) {
        x = graphLeft + graphWidth;
      }

      let value = cleanFloat(stepPos);
      let formattedValue = value.toLocaleString(undefined, {
        useGrouping: false,
        maximumFractionDigits: timeFractionDigits
      });
      if (isStartAt0) {
        formattedValue = t("units.relativeValue", { value: formattedValue });
      }
      let text = isolateValue(
        t("units.values.seconds", {
          value: formattedValue,
          count: value
        })
      );

      context.globalAlpha = 1;
      context.fillText(text, x, graphTop + graphHeight + 15);
      context.beginPath();
      context.moveTo(x, graphTop + graphHeight);
      context.lineTo(x, graphTop + graphHeight + 5);
      context.stroke();

      context.globalAlpha = 0.1;
      context.beginPath();
      context.moveTo(x, graphTop);
      context.lineTo(x, graphTop + graphHeight);
      context.stroke();

      stepPos += timeStepSize;
    }
  }

  /**
   * Renders a stepped numeric series, collapsing samples within the same physical
   * X pixel column into a single vertical min/max segment.
   */
  private drawSteppedLine(
    context: CanvasRenderingContext2D,
    field: LineGraphRendererCommand_NumericField,
    xScaler: ValueScaler,
    yScaler: ValueScaler,
    graphLeft: number,
    graphWidth: number,
    devicePixelRatio: number
  ) {
    context.beginPath();
    context.moveTo(graphLeft + graphWidth, yScaler.calculate(field.values[field.values.length - 1]));
    let i = field.values.length - 1;
    while (true) {
      let x = xScaler.calculate(field.timestamps[i]);

      // Render start of current data point
      let value = field.values[i];
      context.lineTo(x, yScaler.calculate(value));

      // Collapse all samples in this pixel column into a vertical range
      let currentX = Math.floor(x * devicePixelRatio);
      let newX = currentX;
      let vertRange = [value, value];
      do {
        i--;
        let value = field.values[i];
        if (value < vertRange[0]) vertRange[0] = value;
        if (value > vertRange[1]) vertRange[1] = value;
        newX = Math.floor(xScaler.calculate(field.timestamps[i]) * devicePixelRatio);
      } while (i >= 0 && newX >= currentX);
      if (i < 0) break;

      // Render vertical range and move to end of previous data point
      context.moveTo(x, yScaler.calculate(vertRange[0]));
      context.lineTo(x, yScaler.calculate(vertRange[1]));
      context.moveTo(x, yScaler.calculate(field.values[i]));
    }
    context.stroke();
  }

  /**
   * Renders a smooth numeric series using per-pixel-column first/min/max/last
   * decimation so zoomed-out high-rate series cap path complexity to O(width)
   * without losing spikes or entry/exit slopes.
   */
  private drawSmoothLine(
    context: CanvasRenderingContext2D,
    field: LineGraphRendererCommand_NumericField,
    xScaler: ValueScaler,
    yScaler: ValueScaler,
    devicePixelRatio: number
  ) {
    context.beginPath();
    let started = false;
    let colPx = NaN;
    let colCount = 0;
    let firstX = 0;
    let firstY = 0;
    let minX = 0;
    let minY = 0;
    let maxX = 0;
    let maxY = 0;
    let lastX = 0;
    let lastY = 0;
    let minBeforeMax = true;

    const flushColumn = () => {
      if (colCount === 0) return;
      if (!started) {
        context.moveTo(firstX, firstY);
        started = true;
      } else {
        context.lineTo(firstX, firstY);
      }
      if (colCount > 1) {
        if (minBeforeMax) {
          if (minY !== firstY) context.lineTo(minX, minY);
          if (maxY !== minY) context.lineTo(maxX, maxY);
        } else {
          if (maxY !== firstY) context.lineTo(maxX, maxY);
          if (minY !== maxY) context.lineTo(minX, minY);
        }
        if (lastY !== (minBeforeMax ? maxY : minY) || lastX !== firstX) {
          context.lineTo(lastX, lastY);
        }
      }
      colCount = 0;
    };

    for (let i = 0; i < field.timestamps.length; i++) {
      const x = xScaler.calculate(field.timestamps[i]);
      const y = yScaler.calculate(field.values[i]);
      const px = Math.floor(x * devicePixelRatio);
      if (colCount === 0 || px !== colPx) {
        flushColumn();
        colPx = px;
        colCount = 1;
        firstX = minX = maxX = lastX = x;
        firstY = minY = maxY = lastY = y;
        minBeforeMax = true;
      } else {
        colCount++;
        lastX = x;
        lastY = y;
        if (y < minY) {
          minY = y;
          minX = x;
          minBeforeMax = false;
        }
        if (y > maxY) {
          maxY = y;
          maxX = x;
          minBeforeMax = true;
        }
      }
    }
    flushColumn();
    context.stroke();
  }

  /**
   * Renders individual sample points with viewport clipping and per-column
   * Y-pixel deduplication (via `pointYGenBuffer`) so repeated samples at the
   * same pixel don't emit redundant `arc()` calls.
   */
  private drawPoints(
    context: CanvasRenderingContext2D,
    field: LineGraphRendererCommand_NumericField,
    xScaler: ValueScaler,
    yScaler: ValueScaler,
    graphLeft: number,
    graphWidth: number,
    graphTop: number,
    graphHeightOpen: number,
    devicePixelRatio: number
  ) {
    const deltaX = graphWidth / Math.max(1, field.timestamps.length - 1);
    const radius = clampValue(Math.log(deltaX * 3.0), 1.0, 5.0);
    const bufferHeight = this.CANVAS.height + 1;
    if (this.pointYGenBuffer.length < bufferHeight) {
      this.pointYGenBuffer = new Int32Array(bufferHeight);
      this.pointYGenCounter = 0;
    }
    const minXClip = graphLeft - radius;
    const maxXClip = graphLeft + graphWidth + radius;
    const minYClip = graphTop - radius;
    const maxYClip = graphTop + graphHeightOpen + radius;

    let lastPx = NaN;
    context.beginPath();
    for (let i = 0; i < field.timestamps.length; i++) {
      const x = xScaler.calculate(field.timestamps[i]);
      if (x < minXClip || x > maxXClip) continue;
      const y = yScaler.calculate(field.values[i]);
      if (y < minYClip || y > maxYClip) continue;

      // Advance generation counter on each new X pixel column for O(1) reset
      const px = Math.floor(x * devicePixelRatio);
      if (px !== lastPx) {
        lastPx = px;
        this.pointYGenCounter++;
        if (this.pointYGenCounter >= 0x7fffffff) {
          this.pointYGenBuffer.fill(0);
          this.pointYGenCounter = 1;
        }
      }

      const py = Math.round(y * devicePixelRatio);
      if (py >= 0 && py < this.pointYGenBuffer.length) {
        if (this.pointYGenBuffer[py] === this.pointYGenCounter) continue;
        this.pointYGenBuffer[py] = this.pointYGenCounter;
      }

      context.moveTo(x + radius, y);
      context.arc(x, y, radius, 0, Math.PI * 2);
    }
    context.fill();
  }

  /**
   * Renders a discrete "samples" row as vertical ticks along a subtle bottom
   * baseline, with inline value text above the duplicate sample ticks.
   * Duplicate samples render as short bottom ticks (deduplicated per physical
   * X pixel column), while value changes render as full-height ticks with labels.
   */
  private drawDiscreteSamples(
    context: CanvasRenderingContext2D,
    field: LineGraphRendererCommand_DiscreteField,
    timeRange: [number, number],
    graphLeft: number,
    graphWidth: number,
    topY: number,
    devicePixelRatio: number
  ) {
    const xScaler = new ValueScaler(timeRange, [graphLeft, graphLeft + graphWidth]);
    const bottomY = topY + 15;

    // Subtle baseline along the bottom edge so gaps/dropouts stand out clearly
    context.strokeStyle = field.color;
    context.globalAlpha = 0.2;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(graphLeft, bottomY);
    context.lineTo(graphLeft + graphWidth, bottomY);
    context.stroke();

    const drawTicks = (timestamps: number[], y0: number, y1: number, alpha: number, lineWidth: number) => {
      if (timestamps.length === 0) return;
      context.globalAlpha = alpha;
      context.lineWidth = lineWidth;
      context.beginPath();
      let lastPx = NaN;
      for (let i = 0; i < timestamps.length; i++) {
        const x = xScaler.calculate(timestamps[i]);
        if (x < graphLeft || x > graphLeft + graphWidth) continue;
        const px = Math.floor(x * devicePixelRatio);
        if (px === lastPx) continue;
        lastPx = px;
        context.moveTo(x, y0);
        context.lineTo(x, y1);
      }
      context.stroke();
    };

    // Draw short bottom ticks for all samples, and full-height ticks for value changes
    drawTicks(field.timestamps, bottomY - 3.5, bottomY, 0.7, 1.5);
    const changeTimestamps = field.changeTimestamps ?? [];
    drawTicks(changeTimestamps, topY, bottomY, 1, 1.5);

    // Draw inline text labels for each value-change span (above the bottom sample ticks)
    if (field.values.length > 0 && changeTimestamps.length > 0) {
      context.globalAlpha = 1;
      context.fillStyle = field.color;
      for (let i = 0; i < changeTimestamps.length; i++) {
        const startX = Math.max(graphLeft, xScaler.calculate(changeTimestamps[i]));
        const endX =
          i + 1 < changeTimestamps.length
            ? Math.min(graphLeft + graphWidth, xScaler.calculate(changeTimestamps[i + 1]))
            : graphLeft + graphWidth;
        if (endX - startX > 10) {
          context.fillText(field.values[i], startX + 5, topY + 5.5, endX - startX - 10);
        }
      }
    }

    context.globalAlpha = 1;
    context.lineWidth = 1;
  }

  /**
   * Renders "states" row. States are drawn as horizontal colored bars with optional inline text labels.
   * If a state is too short to fit the text label, it will be drawn as a short vertical tick instead.
   */
  private drawDiscreteStates(
    context: CanvasRenderingContext2D,
    field: LineGraphRendererCommand_DiscreteField,
    timeRange: [number, number],
    graphLeft: number,
    graphWidth: number,
    topY: number
  ) {
    const xScaler = new ValueScaler(timeRange, [graphLeft, graphLeft + graphWidth]);
    const graphRight = graphLeft + graphWidth;
    const shortStates: [number, string][] = [];
    for (let i = 0; i < field.timestamps.length; i++) {
      const isLast = i === field.timestamps.length - 1;
      const startX = Math.max(graphLeft, Math.round(xScaler.calculate(field.timestamps[i])));
      const endX = isLast ? graphRight : Math.min(graphRight, Math.round(xScaler.calculate(field.timestamps[i + 1])));
      const color = field.colorMap?.[field.values[i]] ?? field.color;
      if (endX <= startX) {
        shortStates.push([startX, color]);
        continue;
      }

      // Draw shape, with a gap to separate it from the previous state
      const gap = i > 0 && endX - startX >= 4 ? 1 : 0;
      context.fillStyle = color;
      context.fillRect(startX + gap, topY, endX - startX - gap, 15);

      // Draw text, unless it would need to be squeezed too much
      const textX = startX + gap + 2;
      const textWidth = endX - textX - 2;
      if (context.measureText(field.values[i]).width * 0.85 <= textWidth) {
        context.fillStyle = getTextColor(color);
        context.fillText(field.values[i], textX, topY + 15 / 2, textWidth);
      }
    }

    // Draw short states on top so that longer states don't cover them
    shortStates.forEach(([x, color]) => {
      context.fillStyle = color;
      context.fillRect(x, topY, 2, 15);
    });
  }

  saveState(): unknown {
    return null;
  }

  restoreState(state: unknown): void {}
}

export type LineGraphRendererCommand = {
  timeRange: [number, number];
  displayOffset: number;
  selectionMode: SelectionMode;
  selectedTime: number | null;
  hoveredTime: number | null;
  grabZoomRange: [number, number] | null;

  leftRange: [number, number];
  rightRange: [number, number];
  showLeftAxis: boolean;
  showRightAxis: boolean;
  leftUnits: Units.UnitConfig | null;
  rightUnits: Units.UnitConfig | null;
  leftFilter: LineGraphFilter;
  rightFilter: LineGraphFilter;
  priorityAxis: "left" | "right";
  leftFields: LineGraphRendererCommand_NumericField[];
  rightFields: LineGraphRendererCommand_NumericField[];
  discreteFields: LineGraphRendererCommand_DiscreteField[];
  alerts: LineGraphRendererCommand_AlertSet;
  commands: LineGraphRendererCommand_Command[];
  commandRowCount: number;
};

export type LineGraphRendererCommand_Command = {
  name: string;
  id: number;
  parentId?: number;
  requirements: string[];
  range: [number, number];
  row: number;
  height: number;
  level: number;
  colorIndex: number | null;
  showBorders: boolean;
};

export type LineGraphRendererCommand_NumericField = {
  timestamps: number[];
  values: number[];
  color: string;
  type: "smooth" | "stepped" | "points";
  size: "normal" | "bold" | "verybold";
};

export type LineGraphRendererCommand_DiscreteField = {
  timestamps: number[];
  values: string[];
  changeTimestamps?: number[];
  color: string;
  colorMap?: { [key: string]: string };
  type: "stripes" | "states" | "graph" | "samples";
  toggleReference: boolean;
  name?: string; // Only for "states"
  fullRange?: [number, number]; // Only for "states", start of the first value and end of the last value
  isLastActive?: boolean; // Only for "states", whether the last value is still active at the end of the log
};

export type LineGraphRendererCommand_AlertSet = LineGraphRendererCommand_Alert[][];

export type LineGraphRendererCommand_Alert = {
  type: "error" | "warning" | "info";
  text: string;
  range: [number, number];
};

/**
 * Formats the label text for a command box.
 *
 * @param name The name of the command.
 * @param requirements The requirements of the command. May be empty.
 */
export function formatCommandLineGraphLabel(name: string, requirements: string[]): string {
  const parts = [name];
  if (requirements.length > 0) {
    const reqsList = "(" + requirements.join(", ") + ")";
    parts.push(reqsList);
  }
  return parts.join(" ");
}

// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.
import { isolateValue } from "../shared/bidi";
import { getRobotStateRanges } from "../shared/log/RobotState";
import {
  calcAxisFractionDigits,
  calcAxisStepSize,
  clampValue,
  cleanFloat,
  isDarkTheme,
  scaleValue
} from "../shared/util";
import ScrollSensor from "./ScrollSensor";

export default class Timeline {
  private STEP_TARGET_PX = 125;

  private CONTAINER: HTMLElement;
  private CANVAS: HTMLCanvasElement;
  private SCROLL_OVERLAY: HTMLElement;

  private scrollSensor: ScrollSensor;
  private mouseDownX = 0;
  private grabZoomActive = false;
  private grabZoomStartTime = 0;
  private lastCursorX: number | null = null;
  private lastCursorInRect = false;
  private scrollTime: number | null = null;
  private zoomInAccumulator = 0;

  constructor(container: HTMLElement) {
    this.CONTAINER = container;
    this.CANVAS = container.getElementsByClassName("timeline-canvas")[0] as HTMLCanvasElement;
    this.SCROLL_OVERLAY = container.getElementsByClassName("timeline-scroll")[0] as HTMLCanvasElement;

    // Hover handling
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      if (this.CONTAINER.hidden || !this.grabZoomActive) return;
      this.lastCursorX = event.clientX - this.SCROLL_OVERLAY.getBoundingClientRect().x;
    });
    this.SCROLL_OVERLAY.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      this.lastCursorX = event.clientX - this.SCROLL_OVERLAY.getBoundingClientRect().x;
      this.lastCursorInRect = true;
    });
    this.SCROLL_OVERLAY.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "touch") return;
      this.lastCursorX = null;
      this.lastCursorInRect = false;
      window.selection.setHoveredTime(null);
    });

    // Selection handling
    this.SCROLL_OVERLAY.addEventListener("pointerdown", (event) => {
      this.mouseDownX = event.clientX - this.SCROLL_OVERLAY.getBoundingClientRect().x;
      if (event.pointerType === "touch") {
        this.lastCursorX = null;
        this.lastCursorInRect = false;
        window.selection.setHoveredTime(null);
        return;
      }
      let hoveredTime = window.selection.getHoveredTime();
      if (event.shiftKey && hoveredTime !== null) {
        this.grabZoomActive = true;
        this.grabZoomStartTime = hoveredTime;
      }
    });
    window.addEventListener("mousemove", () => {
      if (this.CONTAINER.hidden) return;
      let hoveredTime = window.selection.getHoveredTime();
      if (this.grabZoomActive && hoveredTime !== null) {
        window.selection.setGrabZoomRange([this.grabZoomStartTime, hoveredTime]);
      }
    });
    window.addEventListener("mouseup", () => {
      if (this.CONTAINER.hidden) return;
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
        let hoveredTime = window.selection.getHoveredTime();
        if (hoveredTime !== null) {
          window.selection.setSelectedTime(hoveredTime);
        } else if (this.SCROLL_OVERLAY.clientWidth > 0) {
          let timeRange = window.selection.getTimelineRange();
          let selectedTime = scaleValue(clickX, [0, this.SCROLL_OVERLAY.clientWidth], timeRange);
          window.selection.setSelectedTime(selectedTime);
        }
      }
    });
    this.SCROLL_OVERLAY.addEventListener("contextmenu", () => {
      window.selection.goIdle();
    });

    // Scroll handling
    this.scrollSensor = new ScrollSensor(
      this.SCROLL_OVERLAY,
      (dx: number, dy: number, _isPan: boolean, cursorX: number) => {
        if (this.isHidden()) return;
        let width = this.SCROLL_OVERLAY.clientWidth;
        let zoomCenterPercent = this.lastCursorX === null && width > 0 ? clampValue(cursorX / width, 0, 1) : null;
        window.selection.applyTimelineScroll(dx, dy, width, zoomCenterPercent);

        // Handle help overlay scrolling
        if (window.preferences && !window.preferences.hasScrolledTimeline && this.scrollTime === null) {
          if (dy < 0) {
            this.zoomInAccumulator += dy;
            if (this.zoomInAccumulator <= -200) {
              this.scrollTime = Date.now();
              setTimeout(() => {
                window.sendMainMessage("update-preferences", { hasScrolledTimeline: true });
              }, 1000);
            }
          }
        }
      }
    );
  }

  private isHidden() {
    return this.CONTAINER.clientHeight === 0;
  }

  periodic() {
    if (this.isHidden()) return;
    this.scrollSensor.periodic();

    // Initial setup and scaling
    const devicePixelRatio = window.devicePixelRatio;
    let context = this.CANVAS.getContext("2d") as CanvasRenderingContext2D;
    let width = this.CONTAINER.clientWidth;
    let height = this.CONTAINER.clientHeight;
    let light = !isDarkTheme();
    let timeRange = window.selection.getTimelineRange();
    this.CANVAS.width = width * devicePixelRatio;
    this.CANVAS.height = height * devicePixelRatio;
    context.scale(devicePixelRatio, devicePixelRatio);
    context.clearRect(0, 0, width, height);
    let helpFont = "200 14px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont";
    let labelFont = "200 12px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont";

    // Calculate step size
    let displayOffset = window.log.getTimestampDisplayOffset();
    let displayTimeRange: [number, number] = [timeRange[0] + displayOffset, timeRange[1] + displayOffset];
    let maxTime = Math.max(Math.abs(displayTimeRange[0]), Math.abs(displayTimeRange[1]));
    let intDigits = maxTime > 0 ? Math.log10(maxTime) + 1 : 1;
    let timeSpan = displayTimeRange[1] - displayTimeRange[0];
    let decDigits = timeSpan < 1 && timeSpan > 0 ? -Math.log10(timeSpan) : 0;
    let extraDigits = Math.max(0, intDigits + decDigits - 3);
    let stepSize = calcAxisStepSize(displayTimeRange, width, this.STEP_TARGET_PX + extraDigits * 12);

    // Draw state ranges
    context.lineWidth = 1;
    let rangeBorders: number[] = [];
    getRobotStateRanges(window.log).forEach((range) => {
      if (range.mode === "disabled") return;
      let startTime = range.start;
      let endTime = range.end === undefined ? timeRange[1] : range.end;
      let isAuto = range.mode === "auto";

      switch (range.mode) {
        case "teleop":
          context.fillStyle = light ? "#5a83ff" : "#3957dd";
          break;
        case "auto":
          context.fillStyle = light ? "#efab28" : "#c38615";
          break;
        case "utility":
          context.fillStyle = light ? "#888888" : "#777777";
          break;
      }
      let startX = clampValue(scaleValue(startTime, timeRange, [0, width]), 0, width);
      let endX = clampValue(scaleValue(endTime, timeRange, [0, width]), 0, width);
      context.fillRect(startX, 0, endX - startX, height);

      if (!rangeBorders.includes(range.start)) {
        rangeBorders.push(range.start);
      }
      if (range.end !== undefined && !rangeBorders.includes(range.end)) {
        rangeBorders.push(range.end);
      }
    });

    // Draw grab zoom range
    let grabZoomRange = window.selection.getGrabZoomRange();
    if (grabZoomRange !== null) {
      let startX = scaleValue(grabZoomRange[0], timeRange, [0, width]);
      let endX = scaleValue(grabZoomRange[1], timeRange, [0, width]);

      context.globalAlpha = 0.6;
      context.fillStyle = "yellow";
      context.fillRect(startX, 0, endX - startX, height);
      context.globalAlpha = 1;
    }

    // Update hovered time
    if (this.lastCursorX !== null && this.lastCursorX > 0 && this.lastCursorX < width) {
      let cursorTime = scaleValue(this.lastCursorX, [0, width], timeRange);
      let nearestRangeBorder = rangeBorders.reduce((prev, border) => {
        if (Math.abs(cursorTime - border) < Math.abs(cursorTime - prev)) {
          return border;
        } else {
          return prev;
        }
      }, Infinity);
      let nearestRangeBorderX = scaleValue(nearestRangeBorder, timeRange, [0, width]);
      window.selection.setHoveredTime(
        Math.abs(this.lastCursorX - nearestRangeBorderX) < 5 ? nearestRangeBorder : cursorTime
      );
    }

    // Draw a vertical marker line at the time
    let markedXs: number[] = [];
    let markTime = (time: number, alpha: number) => {
      if (time >= timeRange[0] && time <= timeRange[1]) {
        context.globalAlpha = alpha;
        context.lineWidth = 1;
        context.strokeStyle = light ? "#222" : "#eee";

        let x = scaleValue(time, timeRange, [0, width]);
        if (x > 1 && x < width - 1) {
          let triangleSideLength = 6;
          let triangleHeight = 0.5 * Math.sqrt(3) * triangleSideLength;

          markedXs.push(x);
          context.beginPath();
          context.moveTo(x, triangleHeight);
          for (let i = x - triangleSideLength / 2; i <= x + triangleSideLength / 2; i++) {
            context.lineTo(i, -1);
            context.moveTo(x, triangleHeight);
          }
          context.lineTo(x, height - triangleHeight);
          for (let i = x - triangleSideLength / 2; i <= x + triangleSideLength / 2; i++) {
            context.lineTo(i, height + 1);
            context.moveTo(x, height - triangleHeight);
          }
          context.stroke();
        }
        context.globalAlpha = 1;
      }
    };

    // Mark hovered and selected times
    let hoveredTime = window.selection.getHoveredTime();
    let selectedTime = window.selection.getSelectedTime();
    if (hoveredTime !== null) markTime(hoveredTime, 0.5);
    if (selectedTime !== null) markTime(selectedTime, 1);

    // Draw tick marks
    let helpText = t(
      window.matchMedia("(pointer: coarse)").matches ? "hub.timelinePinchToZoom" : "hub.timelineScrollToZoom"
    );
    context.font = helpFont;
    let helpTextWidth = context.measureText(helpText).width;

    // Reset scrollTime once preference is set
    let hasScrolledTimeline = window.preferences?.hasScrolledTimeline ?? false;
    if (hasScrolledTimeline) {
      this.scrollTime = null;
      this.zoomInAccumulator = 0;
    }

    // Calculate opacity of help text
    let helpTextOpacity = 0.5;
    if (hasScrolledTimeline) {
      helpTextOpacity = 0;
    } else if (this.scrollTime !== null) {
      let elapsed = Date.now() - this.scrollTime;
      if (elapsed < 600) {
        helpTextOpacity = 0.5;
      } else if (elapsed < 1000) {
        helpTextOpacity = 0.5 * (1 - (elapsed - 600) / 400);
      } else {
        helpTextOpacity = 0;
      }
    }

    context.lineWidth = 0.5;
    context.strokeStyle = light ? "#222" : "#eee";
    context.fillStyle = light ? "#222" : "#eee";
    context.textAlign = "center";
    context.textBaseline = "middle";
    let isStartAt0 = window.preferences?.timestamps !== "original";
    let fractionDigits = calcAxisFractionDigits(stepSize);
    let stepPos = Math.ceil(cleanFloat(displayTimeRange[0] / stepSize)) * stepSize;
    let iterCount = 0;
    while (iterCount++ < 100) {
      let x = scaleValue(stepPos, displayTimeRange, [0, width]);
      if (x > width + 1) {
        break;
      }

      let value = cleanFloat(stepPos);
      let formattedValue = value.toLocaleString(undefined, {
        useGrouping: false,
        maximumFractionDigits: fractionDigits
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
      context.font = labelFont;
      let textWidth = context.measureText(text).width;
      let textX = clampValue(x, textWidth / 2 + 3, width - textWidth / 2 - 3);
      let textXRange = [textX - textWidth / 2, textX + textWidth / 2];

      let markDistance = markedXs.reduce((min, x) => {
        let dist = 0;
        if (x < textXRange[0]) dist = textXRange[0] - x;
        if (x > textXRange[1]) dist = x - textXRange[1];
        return dist < min ? dist : min;
      }, Infinity);

      let helpLeft = width / 2 - helpTextWidth / 2;
      let helpRight = width / 2 + helpTextWidth / 2;
      let helpDistance = Infinity;
      if (helpRight < textXRange[0]) helpDistance = textXRange[0] - helpRight;
      else if (helpLeft > textXRange[1]) helpDistance = helpLeft - textXRange[1];
      else helpDistance = 0;

      // Adjust min distance based on help text opacity.
      let adjustedHelpDistance = helpDistance;
      if (helpTextOpacity === 0) {
        adjustedHelpDistance = Infinity;
      } else {
        let opacityRatio = helpTextOpacity / 0.5;
        adjustedHelpDistance = helpDistance / opacityRatio;
      }

      let minDistance = Math.min(markDistance, adjustedHelpDistance);
      context.globalAlpha = clampValue(scaleValue(minDistance, [0, 20], [0.2, 0.5]), 0, 1);
      context.fillText(text, textX, height / 2);

      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, 8);
      context.moveTo(x, height - 8);
      context.lineTo(x, height);
      context.stroke();

      stepPos += stepSize;
    }

    // Draw help text in center
    if (helpTextOpacity > 0) {
      context.font = helpFont;
      context.fillStyle = light ? "#222" : "#eee";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.globalAlpha = helpTextOpacity;
      context.fillText(helpText, width / 2, height / 2);
    }
    context.globalAlpha = 1;
  }
}

// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { SourceListItemState, SourceListState } from "../../shared/SourceListConfig";
import {
  collectPerSample,
  collectTimeWeighted,
  computeStateStatistics,
  computeWeightedStatistics
} from "../../shared/StatisticsUtil";
import { getRobotStateRanges } from "../../shared/log/RobotState";
import { StatisticsRendererCommand } from "../../shared/renderers/StatisticsRenderer";
import { arraysEqual, cleanFloat, createUUID } from "../../shared/util";
import SourceList from "../SourceList";
import StatisticsController_Config from "./StatisticsController_Config";
import TabController from "./TabController";

export default class StatisticsController implements TabController {
  UUID = createUUID();

  private UPDATE_PERIOD_MS = 100;
  private MAX_BINS = 1000;

  private TIME_RANGE: HTMLSelectElement;
  private RANGE_MIN: HTMLInputElement;
  private RANGE_MAX: HTMLInputElement;
  private STEP_SIZE: HTMLInputElement;

  private sourceList: SourceList;
  private command: StatisticsRendererCommand = {
    changeCounter: 0,
    bins: [],
    stepSize: 1,
    fields: [],
    stateFields: []
  };
  private shouldUpdate = true;
  private lastSourceStr = "";
  private lastTimelineRange: [number, number] = [0, 0];
  private lastUpdateTime = 0;

  constructor(root: HTMLElement) {
    this.sourceList = new SourceList(root.firstElementChild as HTMLElement, StatisticsController_Config, []);
    this.TIME_RANGE = root.getElementsByClassName("time-range")[0] as HTMLSelectElement;
    this.RANGE_MIN = root.getElementsByClassName("range-min")[0] as HTMLInputElement;
    this.RANGE_MAX = root.getElementsByClassName("range-max")[0] as HTMLInputElement;
    this.STEP_SIZE = root.getElementsByClassName("step-size")[0] as HTMLInputElement;

    // Schedule updates when inputs change
    [this.TIME_RANGE, this.RANGE_MIN, this.RANGE_MAX, this.STEP_SIZE].forEach((input) =>
      input.addEventListener("change", () => (this.shouldUpdate = true))
    );
    [this.RANGE_MIN, this.RANGE_MAX, this.STEP_SIZE].forEach((input) =>
      input.addEventListener("change", () => this.updateHistogramInputs())
    );

    // Set initial values for histogram inputs
    this.RANGE_MIN.value = "0";
    this.RANGE_MAX.value = "10";
    this.STEP_SIZE.value = "1";
    this.updateHistogramInputs();
  }

  /** Updates the step size for each histogram input. */
  private updateHistogramInputs() {
    if (Number(this.STEP_SIZE.value) <= 0) {
      this.STEP_SIZE.value = cleanFloat(Number(this.STEP_SIZE.step) * 0.9).toString();
    }
    let range = Math.abs(Number(this.RANGE_MAX.value) - Number(this.RANGE_MIN.value));
    if (range / Number(this.STEP_SIZE.value) > this.MAX_BINS) {
      this.STEP_SIZE.value = cleanFloat(range / this.MAX_BINS).toString();
    }
    let step = Math.pow(10, Math.floor(Math.log10(Number(this.STEP_SIZE.value))));
    this.STEP_SIZE.step = step.toString();

    let minMaxStep = Math.pow(10, Math.ceil(Math.log10(Number(this.STEP_SIZE.value))));
    this.RANGE_MIN.step = minMaxStep.toString();
    this.RANGE_MAX.step = minMaxStep.toString();
  }

  saveState(): unknown {
    return {
      sources: this.sourceList.getState(),
      timeRange: this.TIME_RANGE.value,
      rangeMin: Number(this.RANGE_MIN.value),
      rangeMax: Number(this.RANGE_MAX.value),
      stepSize: Number(this.STEP_SIZE.value)
    };
  }

  restoreState(state: unknown): void {
    if (typeof state !== "object" || state === null) return;

    if ("sources" in state) {
      this.sourceList.setState(state.sources as SourceListState);
    }
    if ("timeRange" in state && typeof state.timeRange === "string") {
      this.TIME_RANGE.value = state.timeRange;
    }
    if ("rangeMin" in state && typeof state.rangeMin === "number") {
      this.RANGE_MIN.value = state.rangeMin.toString();
    }
    if ("rangeMax" in state && typeof state.rangeMax === "number") {
      this.RANGE_MAX.value = state.rangeMax.toString();
    }
    if ("stepSize" in state && typeof state.stepSize === "number") {
      this.STEP_SIZE.value = state.stepSize.toString();
    }
    this.updateHistogramInputs();
  }

  refresh(): void {
    this.sourceList.refresh();
    this.shouldUpdate = true;
  }

  newAssets(): void {}

  getActiveFields(): string[] {
    return this.sourceList.getActiveFields();
  }

  showTimeline(): boolean {
    return this.TIME_RANGE.value === "visible";
  }

  getCommand(): StatisticsRendererCommand {
    // Update time range options
    let isLive = window.selection.getCurrentLiveTime() !== null;
    Array.from(this.TIME_RANGE.children).forEach((option) => {
      if (option.classList.contains("live-only")) {
        (option as HTMLOptionElement).disabled = !isLive;
      }
    });

    // Check if command should be updated
    let sourcesStr = JSON.stringify(this.sourceList.getState());
    let currentTime = new Date().getTime();
    let isLiveMode = window.selection.getCurrentLiveTime() !== null && this.TIME_RANGE.value.startsWith("live");
    let visibleChanged =
      this.TIME_RANGE.value === "visible" && !arraysEqual(window.selection.getTimelineRange(), this.lastTimelineRange);
    if (
      (this.shouldUpdate || sourcesStr !== this.lastSourceStr || isLiveMode || visibleChanged) &&
      currentTime - this.lastUpdateTime > this.UPDATE_PERIOD_MS
    ) {
      this.shouldUpdate = false;
      this.lastSourceStr = sourcesStr;
      this.lastTimelineRange = [...window.selection.getTimelineRange()];
      this.lastUpdateTime = currentTime;

      // Get bins
      this.updateHistogramInputs;
      let min = Number(this.RANGE_MIN.value);
      let max = Number(this.RANGE_MAX.value);
      let step = Number(this.STEP_SIZE.value);
      if (step <= 0) step = 1;
      let bins: number[] = [];
      for (let i = min; i < max && bins.length < this.MAX_BINS; i += step) {
        bins.push(i);
      }

      // Compute valid time intervals for the selected time range
      const [logStart, logEnd] = window.log.getTimestampRange();
      const liveTime = window.selection.getCurrentLiveTime() ?? logEnd;
      const timelineRange = window.selection.getTimelineRange();
      let validRanges: [number, number][] = [];
      const addRange = (start: number, end: number) => {
        const clampedStart = Math.max(logStart, start);
        const clampedEnd = Math.min(logEnd, end);
        if (clampedEnd > clampedStart) {
          validRanges.push([clampedStart, clampedEnd]);
        }
      };
      switch (this.TIME_RANGE.value) {
        case "full":
          addRange(logStart, logEnd);
          break;
        case "visible":
          addRange(timelineRange[0], timelineRange[1]);
          break;
        case "live-30":
          addRange(liveTime - 30, liveTime);
          break;
        case "live-10":
          addRange(liveTime - 10, liveTime);
          break;
        case "enabled":
        case "auto":
        case "teleop": {
          const stateRanges = getRobotStateRanges(window.log);
          if (stateRanges !== null) {
            stateRanges.forEach((range) => {
              const matches =
                (this.TIME_RANGE.value === "enabled" && range.mode !== "disabled") ||
                (this.TIME_RANGE.value === "auto" && range.mode === "auto") ||
                (this.TIME_RANGE.value === "teleop" && range.mode === "teleop");
              if (matches) {
                addRange(range.start, range.end ?? logEnd);
              }
            });
          }
          break;
        }
      }

      // Get fields
      let fields: StatisticsRendererCommand["fields"] = [];
      let stateFields: StatisticsRendererCommand["stateFields"] = [];
      let sources = this.sourceList.getState(true);
      for (let i = 0; i < sources.length; i++) {
        let source = sources[i];
        let typeConfig = StatisticsController_Config.types.find((typeConfig) => typeConfig.key === source.type);
        if (typeConfig?.childOf !== undefined) continue; // This is a child, don't render

        // Find children
        let children: SourceListItemState[] = [];
        while (
          sources.length > i + 1 &&
          StatisticsController_Config.types.find((typeConfig) => typeConfig.key === sources[i + 1].type)?.childOf !==
            undefined
        ) {
          i++;
          children.push(sources[i]);
        }

        // Add field from source
        let addField = (source: SourceListItemState, refSource?: SourceListItemState) => {
          const isPerSample = source.options.sampling === "samples";
          const data = window.log.getNumber(source.logKey, -Infinity, Infinity, {
            includeDuplicates: isPerSample
          });
          const refData =
            refSource === undefined ? undefined : window.log.getNumber(refSource.logKey, -Infinity, Infinity);
          if (data === undefined || data.timestamps.length === 0) return;

          const applyReference = (value: number, refValue: number): number => {
            switch (source.type) {
              case "relativeError":
                return value - refValue;
              case "absoluteError":
                return Math.abs(value - refValue);
              default:
                return value;
            }
          };

          const weightedSamples = isPerSample
            ? collectPerSample(data, refData, validRanges, applyReference)
            : collectTimeWeighted(data, refData, validRanges, applyReference);

          // Accumulate histogram weights (duration in seconds for time-weighted, sample count for per-sample)
          let histogramCounts: number[] = bins.map(() => 0);
          weightedSamples.forEach(({ value, weight }) => {
            let binIndex = Math.floor((value - min) / step);
            if (binIndex >= 0 && binIndex < bins.length) {
              histogramCounts[binIndex] += weight;
            }
          });
          if (!isPerSample) {
            histogramCounts = histogramCounts.map((count) => cleanFloat(count));
          }

          // Compute statistics
          const statistics = computeWeightedStatistics(weightedSamples, isPerSample);

          // Add field
          fields.push({
            title: source.alias ?? source.logKey,
            color: source.options.color,
            sampling: isPerSample ? "samples" : "time",
            histogramCounts: histogramCounts,
            stats: statistics
          });
        };

        // Add fields based on type
        if (source.type === "independent") {
          addField(source);
        } else if (source.type === "states") {
          const data = window.log.getRange(source.logKey, -Infinity, Infinity);
          if (data !== undefined) {
            stateFields.push({
              title: source.alias ?? source.logKey,
              color: source.options.color,
              states: computeStateStatistics(data, validRanges)
            });
          }
        } else {
          children.forEach((child) => {
            addField(child, source);
          });
        }
      }

      // Update command
      this.command = {
        changeCounter: this.command.changeCounter + 1,
        bins: bins,
        stepSize: step,
        fields: fields,
        stateFields: stateFields
      };
    }

    return this.command;
  }
}

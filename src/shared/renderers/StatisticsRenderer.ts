// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { Chart, ChartDataset, LegendOptions, LinearScaleOptions, TooltipCallbacks, registerables } from "chart.js";
import { isolateAuto } from "../bidi";
import { ensureThemeContrast } from "../Colors";
import { StateStatistics } from "../StatisticsUtil";
import { cleanFloat, formatNumber, isDarkTheme } from "../util";
import TabRenderer from "./TabRenderer";

export default class StatisticsRenderer implements TabRenderer {
  private static registeredChart = false;
  private static MAX_STATE_ROWS = 100;

  private VALUES_TABLE_CONTAINER: HTMLElement;
  private VALUES_TABLE_BODY: HTMLElement;
  private STATES_TABLE: HTMLTableElement;
  private HISTOGRAM_CONTAINER: HTMLElement;

  private changeCounter = -1;
  private firstRender = true;
  private lastIsLight: boolean | null = null;
  private histogram: Chart;

  /** Registers all Chart.js elements. */
  private static registerChart() {
    if (!this.registeredChart) {
      this.registeredChart = true;
      Chart.register(...registerables);
    }
  }

  constructor(root: HTMLElement) {
    this.VALUES_TABLE_CONTAINER = root.getElementsByClassName("stats-values-container")[0] as HTMLElement;
    this.VALUES_TABLE_BODY = this.VALUES_TABLE_CONTAINER.firstElementChild?.firstElementChild as HTMLElement;
    this.STATES_TABLE = document.createElement("table");
    this.STATES_TABLE.classList.add("stats-values", "stats-states");
    this.VALUES_TABLE_CONTAINER.prepend(this.STATES_TABLE);
    this.HISTOGRAM_CONTAINER = root.getElementsByClassName("stats-histogram-container")[0] as HTMLElement;

    // Create chart
    StatisticsRenderer.registerChart();
    this.histogram = new Chart(this.HISTOGRAM_CONTAINER.firstElementChild as HTMLCanvasElement, {
      type: "bar",
      data: {
        labels: [],
        datasets: []
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          duration: 0
        },
        interaction: {
          mode: "index",
          intersect: false
        },
        plugins: {
          legend: {
            onClick: () => {}
          }
        },
        scales: {
          x: {
            type: "linear",
            stacked: true,
            offset: false,
            grid: {
              offset: false
            },
            ticks: {
              stepSize: 1
            }
          },
          yTime: {
            type: "linear",
            position: "left",
            stacked: false,
            grace: 0.1,
            display: true,
            title: {
              display: true,
              text: t("hub.statistics.metrics.duration")
            },
            ticks: {
              callback: (value) => t("units.values.seconds", { value: formatNumber(cleanFloat(Number(value))) })
            }
          },
          ySamples: {
            type: "linear",
            position: "right",
            stacked: false,
            grace: 0.1,
            display: false,
            title: {
              display: true,
              text: t("hub.statistics.metrics.count")
            },
            grid: {
              drawOnChartArea: false
            }
          }
        }
      }
    });
  }

  saveState(): unknown {
    return null;
  }

  restoreState(state: unknown): void {}

  getAspectRatio(): number | null {
    return null;
  }

  /** Updates the table with the time spent in each state. */
  private updateStatesTable(command: StatisticsRendererCommand) {
    const body = document.createElement("tbody");
    const addRow = (className: string, cells: string[]) => {
      const row = document.createElement("tr");
      row.classList.add(className);
      cells.forEach((text) => {
        const cell = document.createElement("td");
        cell.innerText = text;
        row.appendChild(cell);
      });
      body.appendChild(row);
      return row;
    };
    command.stateFields.forEach((field) => {
      const title = addRow("section", [isolateAuto(field.title)]).firstElementChild as HTMLTableCellElement;
      title.colSpan = 4;
      title.style.color = ensureThemeContrast(field.color);
      addRow(
        "header",
        ["state", "duration", "percent", "entries"].map((key) => t("hub.statistics.states." + key))
      );
      const totalDuration = field.states.reduce((total, { duration }) => total + duration, 0);
      field.states.slice(0, StatisticsRenderer.MAX_STATE_ROWS).forEach(({ state, duration, entries }) => {
        addRow("values", [
          isolateAuto(state),
          formatNumber(duration, 2),
          (duration / totalDuration).toLocaleString(undefined, {
            style: "percent",
            minimumFractionDigits: 1,
            maximumFractionDigits: 1
          }),
          formatNumber(entries, 0)
        ]);
      });
      if (field.states.length === 0) {
        addRow("values", ["-", "-", "-", "-"]);
      }
      const hiddenCount = field.states.length - StatisticsRenderer.MAX_STATE_ROWS;
      if (hiddenCount > 0) {
        const cell = addRow("header", [t("hub.statistics.states.hidden", { count: hiddenCount })])
          .firstElementChild as HTMLTableCellElement;
        cell.colSpan = 4;
      }
    });
    this.STATES_TABLE.replaceChildren(body);

    // Hide the numeric table and histogram if there are only states
    const showStates = command.stateFields.length > 0;
    const showNumeric = command.fields.length > 0 || !showStates;
    this.STATES_TABLE.hidden = !showStates;
    this.VALUES_TABLE_BODY.parentElement!.hidden = !showNumeric;
    this.HISTOGRAM_CONTAINER.hidden = !showNumeric;
  }

  render(command: StatisticsRendererCommand): void {
    // Update histogram layout
    const isRtl = document.documentElement.dir === "rtl";
    if (isRtl) {
      this.HISTOGRAM_CONTAINER.style.right = (this.VALUES_TABLE_CONTAINER.offsetWidth + 10).toString() + "px";
      this.HISTOGRAM_CONTAINER.style.left = "";
    } else {
      this.HISTOGRAM_CONTAINER.style.left = (this.VALUES_TABLE_CONTAINER.offsetWidth + 10).toString() + "px";
      this.HISTOGRAM_CONTAINER.style.right = "";
    }

    // Update histogram colors
    const isLight = !isDarkTheme();
    if (isLight !== this.lastIsLight) {
      this.lastIsLight = isLight;
      const fgColor = isLight ? "#222" : "#eee";
      const gridColor = isLight ? "#eee" : "#333";
      (this.histogram.options.plugins!.legend as LegendOptions<"bar">).labels.color = fgColor;
      const xAxisOptions = this.histogram.options.scales!.x as LinearScaleOptions;
      const yTimeOptions = this.histogram.options.scales!.yTime as LinearScaleOptions;
      const ySamplesOptions = this.histogram.options.scales!.ySamples as LinearScaleOptions;
      [xAxisOptions, yTimeOptions, ySamplesOptions].forEach((axis) => {
        axis.ticks.color = fgColor;
        axis.border.color = fgColor;
        axis.grid.color = gridColor;
        if (axis.title) axis.title.color = fgColor;
      });
      this.histogram.update();
    }

    // Update data
    if (command.changeCounter !== this.changeCounter || this.firstRender) {
      this.firstRender = false;
      this.changeCounter = command.changeCounter;
      this.updateStatesTable(command);

      // Clear values
      while (this.VALUES_TABLE_BODY.firstChild) {
        this.VALUES_TABLE_BODY.removeChild(this.VALUES_TABLE_BODY.firstChild);
      }

      // Add a new section header
      let addSection = (keySuffix: string) => {
        let row = document.createElement("tr");
        this.VALUES_TABLE_BODY.appendChild(row);
        row.classList.add("section");
        let cell = document.createElement("td");
        row.appendChild(cell);
        cell.colSpan = Math.max(1 + command.fields.length, 2);
        cell.innerText = t("hub.statistics.sections." + keySuffix);
      };

      // Add a new row with data
      let addValues = (
        keySuffix: string,
        digits: number,
        getValue: (stats: StatisticsRendererCommand_Stats) => number
      ) => {
        let row = document.createElement("tr");
        this.VALUES_TABLE_BODY.appendChild(row);
        row.classList.add("values");
        let titleCell = document.createElement("td");
        row.appendChild(titleCell);
        titleCell.innerText = t("hub.statistics.metrics." + keySuffix);
        command.fields.forEach((field) => {
          let color = ensureThemeContrast(field.color);
          let valueCell = document.createElement("td");
          row.appendChild(valueCell);
          let value = getValue(field.stats);
          if (isNaN(value)) {
            valueCell.innerText = "-";
          } else {
            valueCell.innerText = formatNumber(value, digits);
          }
          valueCell.style.color = color;
        });
        if (command.fields.length === 0) {
          let valueCell = document.createElement("td");
          row.appendChild(valueCell);
          valueCell.innerText = "-";
        }
      };

      // Add all rows
      const hasCount = command.fields.some((field) => !isNaN(field.stats.count));
      const hasDuration = command.fields.some((field) => !isNaN(field.stats.duration));
      addSection("summary");
      if (hasCount) addValues("count", 0, (x) => x.count);
      if (hasDuration || !hasCount) addValues("duration", 3, (x) => x.duration);
      addValues("min", 3, (x) => x.min);
      addValues("max", 3, (x) => x.max);
      addSection("center");
      addValues("mean", 3, (x) => x.mean);
      addValues("median", 3, (x) => x.median);
      addValues("mode", 3, (x) => x.mode);
      addValues("geometricMean", 3, (x) => x.geometricMean);
      addValues("harmonicMean", 3, (x) => x.harmonicMean);
      addValues("quadraticMean", 3, (x) => x.quadraticMean);
      addSection("spread");
      addValues("standardDeviation", 3, (x) => x.standardDeviation);
      addValues("medianAbsoluteDeviation", 3, (x) => x.medianAbsoluteDeviation);
      addValues("interquartileRange", 3, (x) => x.interquartileRange);
      addValues("skewness", 3, (x) => x.skewness);
      addSection("percentiles");
      addValues("percentile01", 3, (x) => x.percentile01);
      addValues("percentile05", 3, (x) => x.percentile05);
      addValues("percentile10", 3, (x) => x.percentile10);
      addValues("percentile25", 3, (x) => x.percentile25);
      addValues("percentile50", 3, (x) => x.percentile50);
      addValues("percentile75", 3, (x) => x.percentile75);
      addValues("percentile90", 3, (x) => x.percentile90);
      addValues("percentile95", 3, (x) => x.percentile95);
      addValues("percentile99", 3, (x) => x.percentile99);

      // Update histogram data and Y axes (time-weighted on left, per-sample on left or right)
      const hasTime = command.fields.some((field) => field.sampling === "time");
      const hasSamples = command.fields.some((field) => field.sampling === "samples");
      const yTimeOptions = this.histogram.options.scales!.yTime as LinearScaleOptions;
      const ySamplesOptions = this.histogram.options.scales!.ySamples as LinearScaleOptions;
      yTimeOptions.display = hasTime || !hasSamples;
      yTimeOptions.title.text = t("hub.statistics.metrics.duration");
      ySamplesOptions.display = hasSamples;
      ySamplesOptions.position = hasTime ? "right" : "left";
      ySamplesOptions.grid.drawOnChartArea = !hasTime;
      ySamplesOptions.title.text = t("hub.statistics.metrics.count");

      const isMultiField = command.fields.length > 1;
      this.histogram.data.labels = command.bins.map((value) => value + command.stepSize / 2);
      this.histogram.data.datasets = command.fields.map((field) => {
        const baseColor = ensureThemeContrast(field.color);
        const dataset: ChartDataset<"bar"> = {
          label: field.title.length > 20 ? "..." + field.title.slice(-20) : field.title,
          data: field.histogramCounts,
          backgroundColor: isMultiField ? baseColor + "80" : baseColor,
          borderColor: baseColor,
          borderWidth: isMultiField ? 1.5 : 0,
          barPercentage: 1,
          categoryPercentage: 1,
          grouped: false,
          yAxisID: field.sampling === "samples" ? "ySamples" : "yTime"
        };
        return dataset;
      });
      (this.histogram.options.scales!.x as LinearScaleOptions).ticks.stepSize = command.stepSize;
      const tooltipCallbacks = this.histogram.options.plugins!.tooltip!.callbacks as TooltipCallbacks<"bar">;
      tooltipCallbacks.title = (items) => {
        if (items.length < 1) {
          return "";
        }
        const item = items[0];
        const x = item.parsed.x!;
        const min = x - command.stepSize / 2;
        const max = x + command.stepSize / 2;
        return t("hub.statistics.histogramRange", {
          min: formatNumber(cleanFloat(min)),
          max: formatNumber(cleanFloat(max))
        });
      };
      tooltipCallbacks.label = (item) => {
        const label = item.dataset.label ?? "";
        const value = item.parsed.y ?? 0;
        const isTime = (item.dataset as ChartDataset<"bar">).yAxisID === "yTime";
        const formattedValue = isTime
          ? t("units.values.seconds", { value: formatNumber(value, 3) })
          : formatNumber(value, 0);
        return t("hub.statistics.histogramLabel", { label: label, value: formattedValue });
      };
      this.histogram.update();
    }
  }
}

export type StatisticsRendererCommand = {
  changeCounter: number;
  bins: number[];
  stepSize: number;
  fields: {
    title: string;
    color: string;
    sampling: "time" | "samples";
    histogramCounts: number[];
    stats: StatisticsRendererCommand_Stats;
  }[];
  stateFields: {
    title: string;
    color: string;
    states: StateStatistics[];
  }[];
};

export type StatisticsRendererCommand_Stats = {
  count: number;
  duration: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  mode: number;
  geometricMean: number;
  harmonicMean: number;
  quadraticMean: number;
  standardDeviation: number;
  medianAbsoluteDeviation: number;
  interquartileRange: number;
  skewness: number;
  percentile01: number;
  percentile05: number;
  percentile10: number;
  percentile25: number;
  percentile50: number;
  percentile75: number;
  percentile90: number;
  percentile95: number;
  percentile99: number;
};

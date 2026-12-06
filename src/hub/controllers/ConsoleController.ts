// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { LogFieldIterator } from "../../shared/log/LogUtil";
import LoggableType from "../../shared/log/LoggableType";
import { getAkitTimestampKeyForField } from "../../shared/log/RobotState";
import { ConsoleRendererCommand } from "../../shared/renderers/ConsoleRenderer";
import { createUUID, lowerBound } from "../../shared/util";
import TabController from "./TabController";

export default class ConsoleController implements TabController {
  UUID = createUUID();

  private ROOT: HTMLElement;
  private TABLE_CONTAINER: HTMLElement;
  private DRAG_HIGHLIGHT: HTMLElement;

  private field: string | null = null;

  constructor(root: HTMLElement) {
    this.ROOT = root;
    this.TABLE_CONTAINER = root.getElementsByClassName("console-table-container")[0] as HTMLElement;
    this.DRAG_HIGHLIGHT = root.getElementsByClassName("console-table-drag-highlight")[0] as HTMLElement;

    // Drag handling
    window.addEventListener("drag-update", (event) => {
      if (this.ROOT.hidden) return;
      let dragData = (event as CustomEvent).detail;
      if (!("fields" in dragData.data)) return;
      let rect = this.TABLE_CONTAINER.getBoundingClientRect();
      let active =
        dragData.x > rect.left && dragData.x < rect.right && dragData.y > rect.top && dragData.y < rect.bottom;
      let fieldType = window.log.getType(dragData.data.fields[0]);
      let structuredType = window.log.getStructuredType(dragData.data.fields[0]);
      let validType =
        fieldType === LoggableType.String ||
        ["Console", "ConsoleLineTimestamp", "ErrorInfoTimestamp", "ProgramCrashInfoTimestamp"].includes(
          structuredType || ""
        );
      this.DRAG_HIGHLIGHT.hidden = true;
      if (active && validType) {
        if (dragData.end) {
          this.field = dragData.data.fields[0];
        } else {
          this.DRAG_HIGHLIGHT.hidden = false;
        }
      }
    });

    // Handle close field event
    this.ROOT.addEventListener("close-field", () => {
      this.field = null;
    });
  }

  saveState(): unknown {
    return this.field;
  }

  restoreState(state: unknown): void {
    if (typeof state === "string" || state === null) {
      this.field = state;
    }
  }

  refresh(): void {}

  newAssets(): void {}

  getActiveFields(): string[] {
    if (this.field !== null) {
      let structuredType = window.log.getStructuredType(this.field);
      if (structuredType === "Console") {
        return [this.field + "/ConsoleLine", this.field + "/ErrorInfo", this.field + "/ProgramCrashInfo"];
      } else {
        return [this.field];
      }
    } else {
      return [];
    }
  }

  showTimeline(): boolean {
    return false;
  }

  getCommand(): ConsoleRendererCommand {
    const isAvailable = this.field !== null && window.log.getFieldKeys().includes(this.field);

    let lines: { timestamp: number; value: string; isError: boolean; isWarning: boolean }[] = [];

    if (isAvailable && this.field) {
      let structuredType = window.log.getStructuredType(this.field);
      let type = window.log.getType(this.field);

      if (type === LoggableType.String) {
        const akitTimestampKey = getAkitTimestampKeyForField(window.log, this.field);
        const akitTimestamps =
          akitTimestampKey !== undefined && akitTimestampKey !== this.field
            ? window.log.getField(akitTimestampKey)?.getTimestamps()
            : undefined;

        if (akitTimestamps !== undefined && akitTimestamps.length > 0) {
          const fieldData = window.log.getString(this.field, -Infinity, Infinity);
          if (fieldData) {
            // Only expand AdvantageKit cycles for console fields that clear to "" on quiet cycles.
            // Older AdvantageKit logs (and non-console state strings) hold the last value across cycles.
            const isAkitConsoleKey =
              this.field.endsWith("/RealOutputs/Console") || this.field.endsWith("/ReplayOutputs/Console");
            let emptyCount = 0;
            for (let i = 0; i < fieldData.values.length; i++) {
              if (fieldData.values[i].length === 0) emptyCount++;
            }
            const usesEmptyClearing =
              isAkitConsoleKey &&
              emptyCount > 0 &&
              (fieldData.values[0].length === 0 ||
                fieldData.values[fieldData.values.length - 1].length === 0 ||
                emptyCount * 2 >= fieldData.values.length - emptyCount);

            if (usesEmptyClearing) {
              for (let i = 0; i < fieldData.timestamps.length; i++) {
                const value = fieldData.values[i];
                if (value.length === 0) continue;
                const valueLower = value.toLowerCase();
                const isError = valueLower.includes("error");
                const isWarning = valueLower.includes("warning");
                const spanStart = fieldData.timestamps[i];
                const spanEnd = i + 1 < fieldData.timestamps.length ? fieldData.timestamps[i + 1] : Infinity;
                let akitIndex = lowerBound(akitTimestamps, spanStart);
                if (akitIndex >= akitTimestamps.length || akitTimestamps[akitIndex] >= spanEnd) {
                  lines.push({
                    timestamp: spanStart,
                    value: value,
                    isError: isError,
                    isWarning: isWarning
                  });
                } else {
                  while (akitIndex < akitTimestamps.length && akitTimestamps[akitIndex] < spanEnd) {
                    lines.push({
                      timestamp: akitTimestamps[akitIndex],
                      value: value,
                      isError: isError,
                      isWarning: isWarning
                    });
                    akitIndex++;
                  }
                }
              }
            } else {
              for (let i = 0; i < fieldData.timestamps.length; i++) {
                const value = fieldData.values[i];
                if (value.length === 0) continue;
                const valueLower = value.toLowerCase();
                lines.push({
                  timestamp: fieldData.timestamps[i],
                  value: value,
                  isError: valueLower.includes("error"),
                  isWarning: valueLower.includes("warning")
                });
              }
            }
          }
        } else {
          let fieldData = window.log.getString(this.field, -Infinity, Infinity, { includeDuplicates: true });
          if (fieldData) {
            for (let i = 0; i < fieldData.timestamps.length; i++) {
              let value = fieldData.values[i];
              if (value.length === 0) continue;
              let valueLower = value.toLowerCase();
              lines.push({
                timestamp: fieldData.timestamps[i],
                value: value,
                isError: valueLower.includes("error"),
                isWarning: valueLower.includes("warning")
              });
            }
          }
        }
      } else {
        let keysToProcess: string[] = [];
        if (structuredType === "Console") {
          keysToProcess = [this.field + "/ConsoleLine", this.field + "/ErrorInfo", this.field + "/ProgramCrashInfo"];
        } else if (
          ["ConsoleLineTimestamp", "ErrorInfoTimestamp", "ProgramCrashInfoTimestamp"].includes(structuredType || "")
        ) {
          keysToProcess = [this.field];
        }

        for (let key of keysToProcess) {
          let type = window.log.getStructuredType(key);
          let rawData = window.log.getRaw(key, -Infinity, Infinity, { includeDuplicates: true });
          if (!rawData) continue;

          if (type === "ConsoleLineTimestamp") {
            let fieldData = window.log.getField(key + "/ConsoleLine")?.getString(-Infinity, Infinity);
            let iter = new LogFieldIterator(fieldData);
            for (let t of rawData.timestamps) {
              let value = iter.getAtTime(t);
              if (value !== undefined) {
                let valueLower = value.toLowerCase();
                lines.push({
                  timestamp: t,
                  value: value,
                  isError: false,
                  isWarning: false
                });
              }
            }
          } else if (type === "ErrorInfoTimestamp") {
            let detailsData = window.log.getField(key + "/ErrorInfo/Details")?.getString(-Infinity, Infinity);
            let locationData = window.log.getField(key + "/ErrorInfo/Location")?.getString(-Infinity, Infinity);
            let callStackData = window.log.getField(key + "/ErrorInfo/CallStack")?.getString(-Infinity, Infinity);
            let isErrorData = window.log.getField(key + "/ErrorInfo/IsError")?.getBoolean(-Infinity, Infinity);

            let detailsIter = new LogFieldIterator(detailsData);
            let locationIter = new LogFieldIterator(locationData);
            let callStackIter = new LogFieldIterator(callStackData);
            let isErrorIter = new LogFieldIterator(isErrorData);

            for (let t of rawData.timestamps) {
              let details = detailsIter.getAtTime(t) ?? "";
              let location = locationIter.getAtTime(t) ?? "";
              let callStack = callStackIter.getAtTime(t) ?? "";
              let isError = isErrorIter.getAtTime(t) ?? false;

              let value = details;
              if (location || callStack) {
                value += "\n" + location + "\n" + callStack;
              }

              lines.push({
                timestamp: t,
                value: value,
                isError: isError,
                isWarning: !isError
              });
            }
          } else if (type === "ProgramCrashInfoTimestamp") {
            let detailsData = window.log.getField(key + "/ProgramCrashInfo/Details")?.getString(-Infinity, Infinity);
            let locationData = window.log.getField(key + "/ProgramCrashInfo/Location")?.getString(-Infinity, Infinity);
            let callStackData = window.log
              .getField(key + "/ProgramCrashInfo/CallStack")
              ?.getString(-Infinity, Infinity);

            let detailsIter = new LogFieldIterator(detailsData);
            let locationIter = new LogFieldIterator(locationData);
            let callStackIter = new LogFieldIterator(callStackData);

            for (let t of rawData.timestamps) {
              let details = detailsIter.getAtTime(t) ?? "";
              let location = locationIter.getAtTime(t) ?? "";
              let callStack = callStackIter.getAtTime(t) ?? "";

              let value = details;
              if (location || callStack) {
                value += "\n" + location + "\n" + callStack;
              }

              lines.push({
                timestamp: t,
                value: value,
                isError: true,
                isWarning: false
              });
            }
          }
        }
      }

      lines.sort((a, b) => a.timestamp - b.timestamp);
    }

    return {
      key: this.field,
      keyAvailable: isAvailable,
      lines: lines,
      displayOffset: window.log.getTimestampDisplayOffset(),

      selectionMode: window.selection.getMode(),
      selectedTime: window.selection.getSelectedTime(),
      hoveredTime: window.selection.getHoveredTime()
    };
  }
}

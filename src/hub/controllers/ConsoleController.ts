// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { findKey, getRelatedFieldKeys } from "../../shared/log/LogKeyUtils";
import { LogFieldIterator } from "../../shared/log/LogUtil";
import LoggableType from "../../shared/log/LoggableType";
import { CONSOLE_KEYS, getAkitTimestampKeyForField } from "../../shared/log/RobotState";
import { ConsoleRendererCommand } from "../../shared/renderers/ConsoleRenderer";
import { createUUID } from "../../shared/util";
import TabController from "./TabController";

export default class ConsoleController implements TabController {
  static fieldPromptCallbacks: { [key: string]: (key: string) => void } = {};

  UUID = createUUID();

  private ROOT: HTMLElement;
  private TABLE_CONTAINER: HTMLElement;
  private FIELD_HEADER: HTMLElement;
  private DRAG_HIGHLIGHT: HTMLElement;

  private field: string | null = null;
  private autoPopulate = true;

  constructor(root: HTMLElement) {
    this.ROOT = root;
    this.TABLE_CONTAINER = root.getElementsByClassName("console-table-container")[0] as HTMLElement;
    let tableBody = this.TABLE_CONTAINER.firstElementChild?.firstElementChild as HTMLElement;
    this.FIELD_HEADER = tableBody.firstElementChild?.lastElementChild?.firstElementChild as HTMLElement;
    this.DRAG_HIGHLIGHT = root.getElementsByClassName("console-table-drag-highlight")[0] as HTMLElement;

    // Auto-populate with a known console field if available
    this.tryAutoPopulate();

    // Drag handling
    window.addEventListener("drag-update", (event) => {
      if (this.ROOT.hidden) return;
      let dragData = (event as CustomEvent).detail;
      if (!("fields" in dragData.data)) return;
      let rect = this.TABLE_CONTAINER.getBoundingClientRect();
      let active =
        dragData.x > rect.left && dragData.x < rect.right && dragData.y > rect.top && dragData.y < rect.bottom;
      let validType = this.isValidField(dragData.data.fields[0]);
      this.DRAG_HIGHLIGHT.hidden = true;
      if (active && validType) {
        if (dragData.end) {
          this.field = dragData.data.fields[0];
          this.autoPopulate = false;
        } else {
          this.DRAG_HIGHLIGHT.hidden = false;
        }
      }
    });

    // Field header context menu
    this.FIELD_HEADER.addEventListener("contextmenu", (event) => {
      if (this.field === null) return;
      let canShowInSidebar = window.log.getFieldKeys().includes(this.field);
      let relatedReplaceKeys = getRelatedFieldKeys(window.log, this.field).filter((candidate) =>
        this.isValidField(candidate)
      );
      window.sendMainMessage("console-field-prompt", {
        uuid: this.UUID,
        key: this.field,
        canShowInSidebar: canShowInSidebar,
        relatedReplaceKeys: relatedReplaceKeys,
        position: [event.clientX, event.clientY]
      });
      ConsoleController.fieldPromptCallbacks[this.UUID] = (newKey) => {
        delete ConsoleController.fieldPromptCallbacks[this.UUID];
        this.field = newKey;
        this.autoPopulate = false;
      };
    });

    // Handle close field event
    this.ROOT.addEventListener("close-field", () => {
      this.field = null;
      this.autoPopulate = false;
    });
  }

  private tryAutoPopulate(): void {
    if (!this.autoPopulate || this.field !== null) return;
    let defaultField = findKey(window.log, CONSOLE_KEYS);
    if (defaultField !== undefined && this.isValidField(defaultField)) {
      this.field = defaultField;
      this.autoPopulate = false;
    }
  }

  private isValidField(key: string): boolean {
    let fieldType = window.log.getType(key);
    let structuredType = window.log.getStructuredType(key);
    return (
      fieldType === LoggableType.String ||
      ["Console", "ConsoleLineTimestamp", "ErrorInfoTimestamp", "ProgramCrashInfoTimestamp"].includes(
        structuredType || ""
      )
    );
  }

  saveState(): unknown {
    return {
      field: this.field,
      autoPopulate: this.autoPopulate
    };
  }

  restoreState(state: unknown): void {
    if (typeof state === "string" || state === null) {
      this.field = state;
      this.autoPopulate = state === null;
    } else if (typeof state === "object") {
      if ("field" in state && (typeof state.field === "string" || state.field === null)) {
        this.field = state.field;
      }
      if ("autoPopulate" in state && typeof state.autoPopulate === "boolean") {
        this.autoPopulate = state.autoPopulate;
      }
    }
    this.tryAutoPopulate();
  }

  refresh(): void {
    this.tryAutoPopulate();
  }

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
        let includeDuplicates = akitTimestampKey === undefined || akitTimestampKey === this.field;
        if (!includeDuplicates) {
          const metadata = window.log.getMetadataString(this.field);
          if (metadata !== "") {
            try {
              const parsed = JSON.parse(metadata);
              if (typeof parsed === "object" && parsed !== null && parsed.clearEmpty === true) {
                includeDuplicates = true;
              }
            } catch {}
          }
        }

        const fieldData = window.log.getString(this.field, -Infinity, Infinity, { includeDuplicates });
        if (fieldData) {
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

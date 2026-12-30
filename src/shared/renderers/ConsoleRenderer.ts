// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { AnsiUp } from "ansi_up";
import { KeyboardUtil } from "../KeyboardUtil";
import { SelectionMode } from "../Selection";
import { IS_LITE } from "../buildConstants";
import { formatTimeWithMS, upperBound } from "../util";
import TabRenderer from "./TabRenderer";

export default class ConsoleRenderer implements TabRenderer {
  private TABLE_CONTAINER: HTMLElement;
  private TABLE_BODY: HTMLElement;
  private JUMP_INPUT: HTMLInputElement;
  private JUMP_BUTTON: HTMLInputElement;
  private EXPORT_BUTTON: HTMLButtonElement | null;
  private HIGHLIGHT_BUTTON: HTMLButtonElement;
  private FILTER_INPUT: HTMLInputElement;
  private FIELD_CELL: HTMLElement;
  private FIELD_TEXT: HTMLElement;
  private FIELD_DELETE: HTMLButtonElement;
  private HAND_ICON: HTMLElement;

  private hasController: boolean;
  private key: string | null = null;
  private keyAvailable = false;
  private lines: { timestamp: number; value: string; isError: boolean; isWarning: boolean }[] = [];
  private renderedRows: {
    row: HTMLTableRowElement;
    timestampCell: HTMLTableCellElement;
    valueCell: HTMLTableCellElement;
  }[] = [];
  private renderedTimestamps: number[] = [];
  private renderedRawValues: string[] = [];
  private renderedIsError: boolean[] = [];
  private renderedIsWarning: boolean[] = [];
  private renderedDisplayOffset: number | null = null;
  private renderedIsStartAt0: boolean | null = null;
  private renderedHighlightActive: boolean | null = null;
  private selectedRow: HTMLTableRowElement | null = null;
  private hoveredRow: HTMLTableRowElement | null = null;
  private lastFilter: string = "";
  private lastScrollPosition: number | null = null;
  private selectionMode: SelectionMode = SelectionMode.Idle;
  private selectedTime: number | null = null;
  private hoveredTime: number | null = null;
  private lastDisplayOffset: number | null = null;
  private lastIsStartAt0: boolean | null = null;
  private displayOffset = 0;

  constructor(root: HTMLElement, hasController: boolean) {
    this.hasController = hasController;
    this.TABLE_CONTAINER = root.getElementsByClassName("console-table-container")[0] as HTMLElement;
    this.TABLE_BODY = this.TABLE_CONTAINER.firstElementChild?.firstElementChild as HTMLElement;
    this.JUMP_INPUT = this.TABLE_BODY.firstElementChild?.firstElementChild?.firstElementChild as HTMLInputElement;
    this.JUMP_BUTTON = this.TABLE_BODY.firstElementChild?.firstElementChild?.lastElementChild as HTMLInputElement;
    this.EXPORT_BUTTON = hasController
      ? (this.TABLE_BODY.firstElementChild?.lastElementChild?.children[1] as HTMLButtonElement)
      : null;
    this.HIGHLIGHT_BUTTON = this.TABLE_BODY.firstElementChild?.lastElementChild?.getElementsByClassName(
      "highlight-button"
    )[0] as HTMLButtonElement;
    this.FILTER_INPUT = this.TABLE_BODY.firstElementChild?.lastElementChild?.lastElementChild as HTMLInputElement;

    this.FIELD_CELL = this.TABLE_BODY.firstElementChild?.lastElementChild as HTMLElement;
    this.FIELD_TEXT = this.FIELD_CELL.firstElementChild?.firstElementChild as HTMLElement;
    this.FIELD_DELETE = this.FIELD_CELL.firstElementChild?.lastElementChild as HTMLButtonElement;

    this.HAND_ICON = root.getElementsByClassName("large-table-hand-icon")[0] as HTMLElement;

    // Hide export button for Lite
    if (IS_LITE && this.EXPORT_BUTTON !== null) {
      this.EXPORT_BUTTON.hidden = true;
    }

    // Jump input handling
    let jump = () => {
      let targetTime = Number(this.JUMP_INPUT.value);
      if (this.JUMP_INPUT.value === "") {
        if (this.selectionMode !== SelectionMode.Idle) {
          targetTime = this.selectedTime as number;
        } else {
          targetTime = 0;
        }
      } else {
        targetTime = targetTime - this.displayOffset;
      }

      // Find target row
      let targetRow = this.lines.findIndex((l) => l.timestamp > targetTime);
      if (targetRow === -1) targetRow = this.lines.length;
      if (targetRow < 1) targetRow = 1;
      targetRow -= 1;
      this.TABLE_CONTAINER.scrollTop = Array.from(this.TABLE_BODY.children).reduce((totalHeight, row, rowIndex) => {
        if (rowIndex > 0 && rowIndex < targetRow + 1) {
          return totalHeight + row.clientHeight;
        } else {
          return totalHeight;
        }
      }, 0);
    };
    this.JUMP_INPUT.addEventListener("keydown", (event) => {
      if (event.code === "Enter") jump();
    });
    this.JUMP_BUTTON.addEventListener("click", jump);
    this.FILTER_INPUT.addEventListener("input", () => this.updateData());

    // Export button
    if (this.EXPORT_BUTTON !== null) {
      this.EXPORT_BUTTON.addEventListener("click", () => {
        if (this.lines.length === 0) {
          window.sendMainMessage("error", {
            title: t("hub.console.cannotExportTitle"),
            content: t("hub.console.addConsoleData")
          });
        } else {
          window.sendMainMessage("export-console", this.lines.map((l) => l.value).join("\n"));
        }
      });
    }

    // Highlight button
    this.HIGHLIGHT_BUTTON.addEventListener("click", () => {
      this.HIGHLIGHT_BUTTON.classList.toggle("active");
      this.updateData();
    });

    // Delete button handling
    this.FIELD_DELETE.addEventListener("click", () => {
      root.dispatchEvent(new CustomEvent("close-field"));
    });

    // Select filter
    window.addEventListener("keydown", (event) => {
      if (
        root === null ||
        root.hidden ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        (event.target instanceof HTMLElement && event.target.isContentEditable)
      ) {
        return;
      }
      if (KeyboardUtil.isPrimaryModifier(event) && KeyboardUtil.matchesKey(event, "f")) {
        this.FILTER_INPUT.select();
      }
    });

    // Set initial placeholder
    this.JUMP_INPUT.placeholder = formatTimeWithMS(0);

    // Update field text
    this.updateData();
  }

  saveState(): unknown {
    return {
      highlight: this.HIGHLIGHT_BUTTON.classList.contains("active")
    };
  }

  restoreState(state: unknown): void {
    if (state === null || typeof state !== "object") return;
    if ("highlight" in state && typeof state.highlight === "boolean") {
      if (state.highlight) {
        this.HIGHLIGHT_BUTTON.classList.add("active");
      } else {
        this.HIGHLIGHT_BUTTON.classList.remove("active");
      }
      this.updateData();
    }
  }

  getAspectRatio(): number | null {
    return null;
  }

  render(command: ConsoleRendererCommand): void {
    // Update selection state
    let wasLocked = this.selectionMode === SelectionMode.Locked;
    this.selectionMode = command.selectionMode;
    this.selectedTime = command.selectedTime;
    this.hoveredTime = command.hoveredTime;

    // Read scroll position before mutating DOM to avoid forced layout
    let unlockedByScroll = false;
    if (this.selectionMode === SelectionMode.Locked) {
      if (this.lastScrollPosition !== null && this.TABLE_CONTAINER.scrollTop < this.lastScrollPosition) {
        window.selection.unlock();
        this.selectionMode = SelectionMode.Idle;
        this.lastScrollPosition = null;
        unlockedByScroll = true;
      }
    } else {
      this.lastScrollPosition = null;
    }

    // Check if data changed
    let dataChanged = command.lines.length !== this.lines.length;
    if (!dataChanged) {
      for (let i = 0; i < command.lines.length; i++) {
        if (
          command.lines[i].timestamp !== this.lines[i].timestamp ||
          command.lines[i].value !== this.lines[i].value ||
          command.lines[i].isError !== this.lines[i].isError ||
          command.lines[i].isWarning !== this.lines[i].isWarning
        ) {
          dataChanged = true;
          break;
        }
      }
    }

    // Update values
    let isStartAt0 = window.preferences?.timestamps !== "original";
    let formatChanged = command.displayOffset !== this.lastDisplayOffset || isStartAt0 !== this.lastIsStartAt0;
    this.lastDisplayOffset = command.displayOffset;
    this.lastIsStartAt0 = isStartAt0;

    let didUpdateData = false;
    if (command.key !== this.key || command.keyAvailable !== this.keyAvailable || dataChanged || formatChanged) {
      this.key = command.key;
      this.keyAvailable = command.keyAvailable;
      this.lines = command.lines;
      this.displayOffset = command.displayOffset;
      this.updateData();
      didUpdateData = true;
    }

    // Update highlights
    this.updateHighlights();

    // Update placeholder for jump input
    let selectedTime = this.selectedTime;
    let placeholder = selectedTime === null ? 0 : selectedTime;
    let displayPlaceholder = placeholder + command.displayOffset;
    let placeholderText = formatTimeWithMS(displayPlaceholder);
    if (isStartAt0) {
      placeholderText = t("units.relativeValue", { value: placeholderText });
    }
    if (this.JUMP_INPUT.placeholder !== placeholderText) {
      this.JUMP_INPUT.placeholder = placeholderText;
    }

    // Scroll to bottom if locked
    if (this.selectionMode === SelectionMode.Locked && !unlockedByScroll) {
      if (didUpdateData || !wasLocked) {
        this.TABLE_CONTAINER.scrollTop = this.TABLE_CONTAINER.scrollHeight - this.TABLE_CONTAINER.clientHeight;
        this.lastScrollPosition = this.TABLE_CONTAINER.scrollTop;
      }
    }
  }

  /** Updates the field text and data. */
  updateData() {
    let isStartAt0 = window.preferences?.timestamps !== "original";

    // Update field text
    if (this.key === null) {
      this.FIELD_TEXT.innerText = "";
      this.FIELD_TEXT.style.textDecoration = "";
      this.FIELD_DELETE.hidden = true;
    } else if (!this.keyAvailable) {
      this.FIELD_TEXT.innerText = this.key;
      this.FIELD_TEXT.style.textDecoration = "line-through";
      this.FIELD_DELETE.hidden = !this.hasController;
    } else {
      this.FIELD_TEXT.innerText = this.key;
      this.FIELD_TEXT.style.textDecoration = "";
      this.FIELD_DELETE.hidden = !this.hasController;
    }

    // Update hand icon
    let showHand = this.hasController && !this.keyAvailable;
    this.HAND_ICON.style.transition = showHand ? "opacity 1s ease-in 1s" : "";
    this.HAND_ICON.style.opacity = showHand ? "0.15" : "0";

    // Get data
    let lines = this.lines;
    const filter = this.FILTER_INPUT.value.toLowerCase();
    if (filter.startsWith("!") ? filter.length > 1 : filter.length > 0) {
      let filteredLines: typeof this.lines = [];
      for (let i = 0; i < lines.length; i++) {
        let value = lines[i].value;
        if (
          filter.startsWith("!")
            ? !value.toLowerCase().includes(filter.slice(1).toLowerCase())
            : value.toLowerCase().includes(filter.toLowerCase())
        ) {
          filteredLines.push(lines[i]);
        }
      }
      lines = filteredLines;
    }

    // Clear extra rows
    while (this.renderedRows.length > lines.length) {
      let removed = this.renderedRows.pop()!;
      this.TABLE_BODY.removeChild(removed.row);
      if (this.selectedRow === removed.row) this.selectedRow = null;
      if (this.hoveredRow === removed.row) this.hoveredRow = null;
    }

    // Add new rows
    if (this.renderedRows.length < lines.length) {
      let fragment = document.createDocumentFragment();
      while (this.renderedRows.length < lines.length) {
        let row = document.createElement("tr");
        let timestampCell = document.createElement("td");
        row.appendChild(timestampCell);
        let valueCell = document.createElement("td");
        row.appendChild(valueCell);
        fragment.appendChild(row);
        this.renderedRows.push({ row, timestampCell, valueCell });

        // Bind selection controls
        row.addEventListener("mouseenter", () => {
          let rowIndex = Array.from(this.TABLE_BODY.children).indexOf(row);
          window.selection.setHoveredTime(this.renderedTimestamps[rowIndex - 1]);
        });
        row.addEventListener("mouseleave", () => {
          window.selection.setHoveredTime(null);
        });
        row.addEventListener("click", () => {
          let rowIndex = Array.from(this.TABLE_BODY.children).indexOf(row);
          window.selection.setSelectedTime(this.renderedTimestamps[rowIndex - 1]);
        });
        row.addEventListener("contextmenu", () => {
          window.selection.goIdle();
        });
      }
      this.TABLE_BODY.appendChild(fragment);
    }

    // Update values
    let highlightActive = this.HIGHLIGHT_BUTTON.classList.contains("active");
    let timestampFormatChanged =
      this.renderedDisplayOffset !== this.displayOffset || this.renderedIsStartAt0 !== isStartAt0;
    let filterChanged = this.lastFilter !== filter;
    let highlightChanged = this.renderedHighlightActive !== highlightActive;
    let prevLength = this.renderedTimestamps.length;

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      let value = line.value;
      let timestamp = line.timestamp;
      let isNewRow = i >= prevLength;

      let timestampChanged = isNewRow || timestampFormatChanged || this.renderedTimestamps[i] !== timestamp;
      let valueChanged = isNewRow || filterChanged || this.renderedRawValues[i] !== value;
      let errorWarningChanged =
        isNewRow ||
        highlightChanged ||
        this.renderedIsError[i] !== line.isError ||
        this.renderedIsWarning[i] !== line.isWarning;

      if (!timestampChanged && !valueChanged && !errorWarningChanged) {
        continue;
      }

      let rowEntry = this.renderedRows[i];

      // Update highlight
      if (errorWarningChanged) {
        rowEntry.row.classList.toggle("error", highlightActive && line.isError);
        rowEntry.row.classList.toggle("warning", highlightActive && line.isWarning);
        this.renderedIsError[i] = line.isError;
        this.renderedIsWarning[i] = line.isWarning;
      }

      // Update timestamp cell
      if (timestampChanged) {
        let displayTime = timestamp + this.displayOffset;
        let text = formatTimeWithMS(displayTime);
        if (isStartAt0) {
          text = t("units.relativeValue", { value: text });
        }
        rowEntry.timestampCell.textContent = text;
        this.renderedTimestamps[i] = timestamp;
      }

      // Update value cell
      if (valueChanged) {
        let valueFormatted = this.formatValue(value, this.FILTER_INPUT.value);
        rowEntry.valueCell.innerHTML = valueFormatted;
        this.renderedRawValues[i] = value;
      }
    }

    this.renderedTimestamps.length = lines.length;
    this.renderedRawValues.length = lines.length;
    this.renderedIsError.length = lines.length;
    this.renderedIsWarning.length = lines.length;
    this.lastFilter = filter;
    this.renderedDisplayOffset = this.displayOffset;
    this.renderedIsStartAt0 = isStartAt0;
    this.renderedHighlightActive = highlightActive;
  }

  /** Updates highlighted times (selected & hovered). */
  private updateHighlights() {
    let getTargetRow = (time: number | null): HTMLTableRowElement | null => {
      if (!time || this.renderedTimestamps.length === 0) return null;
      let target = upperBound(this.renderedTimestamps, time);
      if (target < 1) target = 1; // Use the first timestamp (0 is the header cell, so the indexes of console cells start at 1)
      return this.renderedRows[target - 1]?.row ?? null;
    };

    let targetSelected: HTMLTableRowElement | null = null;
    let targetHovered: HTMLTableRowElement | null = null;
    switch (this.selectionMode) {
      case SelectionMode.Idle:
        targetHovered = getTargetRow(this.hoveredTime);
        break;
      case SelectionMode.Static:
      case SelectionMode.Playback:
        targetSelected = getTargetRow(this.selectedTime);
        targetHovered = getTargetRow(this.hoveredTime);
        break;
      case SelectionMode.Locked:
        break;
    }

    if (this.selectedRow !== targetSelected) {
      this.selectedRow?.classList.remove("selected");
      targetSelected?.classList.add("selected");
      this.selectedRow = targetSelected;
    }
    if (this.hoveredRow !== targetHovered) {
      this.hoveredRow?.classList.remove("hovered");
      targetHovered?.classList.add("hovered");
      this.hoveredRow = targetHovered;
    }
  }

  /** Formats a console log line containing ANSI escape sequences to HTML with filter highlighting. */
  private formatValue(value: string, filter: string): string {
    let normalized = value.replace(/\\(?:033|x1b|x1B|e)(?=\[[0-9;:]*[a-zA-Z])/g, "\x1b");
    normalized = normalized.replace(/\\r\\n|\\n/g, "\n");

    const ansiUp = new AnsiUp();
    let html = ansiUp.ansi_to_html(normalized);

    if (filter.length > 0 && !filter.startsWith("!")) {
      const parts = html.split(/(<[^>]*>)/g);
      const filterLower = filter.toLowerCase();
      html = parts
        .map((part) => {
          if (part.startsWith("<") && part.endsWith(">")) {
            return part;
          }
          let formatted = "";
          let lastPosition = -1;
          let position = -1;
          while (
            position + filter.length < part.length &&
            (position = part.toLowerCase().indexOf(filterLower, position === -1 ? 0 : position + filter.length)) > -1
          ) {
            if (lastPosition === -1) {
              formatted += part.substring(0, position);
            } else {
              formatted += part.substring(lastPosition + filter.length, position);
            }
            formatted += '<span class="highlight">' + part.substring(position, position + filter.length) + "</span>";
            lastPosition = position;
          }
          if (lastPosition !== -1) {
            formatted += part.substring(lastPosition + filter.length);
          } else {
            formatted = part;
          }
          return formatted;
        })
        .join("");
    }
    return html.replaceAll("\n", "<br />");
  }
}

export type ConsoleRendererCommand = {
  key: string | null;
  keyAvailable: boolean;
  lines: {
    timestamp: number;
    value: string;
    isError: boolean;
    isWarning: boolean;
  }[];
  displayOffset: number;

  selectionMode: SelectionMode;
  selectedTime: number | null;
  hoveredTime: number | null;
};

// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import ButtonRect from "../shared/ButtonRect";
import { ensureThemeContrast } from "../shared/Colors";
import {
  SourceListConfig,
  SourceListItemState,
  SourceListState,
  SourceListTypeConfig,
  SourceListTypeMemoryEntry,
  getSourceListPrefix,
  isChildOf,
  tType,
  tValue
} from "../shared/SourceListConfig";
import { isolateAuto, isolateListComponents, isolateRtl, isolateValue } from "../shared/bidi";
import {
  grabModuleVelocities,
  grabPosesAuto,
  grabRobotVelocities,
  rotation3dTo2d,
  rotation3dToRPY
} from "../shared/geometry";
import { getDSAlertCounts } from "../shared/log/LogAlertState";
import { getRelatedFieldKeys } from "../shared/log/LogKeyUtils";
import { getMechanismState } from "../shared/log/LogMechanismState";
import { formatMetadataString, getFieldMetadataWithParent, getLogValueText, getOrDefault } from "../shared/log/LogUtil";
import LoggableType from "../shared/log/LoggableType";
import { Units } from "../shared/units";
import { createUUID, formatNumber, isDarkTheme, jsonCopy } from "../shared/util";

export default class SourceList {
  private DRAG_THRESHOLD_PX = 5;

  static typePromptCallbacks: { [key: string]: (state: SourceListItemState) => void } = {};
  static relatedPromptCallbacks: { [key: string]: (action: "replace" | "add", keys: string[]) => void } = {};
  static clearPromptCallbacks: { [key: string]: () => void } = {};

  private UUID = createUUID();
  private ITEM_TEMPLATE = document.getElementById("sourceListItemTemplate")?.firstElementChild as HTMLElement;
  private ROOT: HTMLElement;
  private TITLE: HTMLElement;
  private EDIT_BUTTON: HTMLButtonElement;
  private CLEAR_BUTTON: HTMLButtonElement;
  private HELP_BUTTON: HTMLButtonElement;
  private LIST: HTMLElement;
  private HAND_ICON: HTMLImageElement;
  private DRAG_HIGHLIGHT: HTMLElement;
  private DRAG_ITEM = document.getElementById("dragItem") as HTMLElement;

  private stopped = false;
  private config: SourceListConfig;
  private prefix: string;
  private configStr: string;
  private state: SourceListState = [];
  private independentAllowedTypes: Set<string> = new Set(); // Types that are not only children
  private parentKeys: Map<string, string> = new Map(); // Map type key to parent key
  private supplementalStateSuppliers: (() => SourceListState)[];
  private getNumberPreview: ((key: string, time: number) => string | null) | undefined;
  private mouseDownInfo: [number, number] | null = null;

  private refreshLastFields: Set<string> = new Set();
  private refreshLastStructTypes: { [key: string]: string | null } = {};
  private refreshLastMetadata: { [key: string]: string } = {};

  /**
   * Creates a new source list controller
   *
   * @param root The top-level HTML element of the source list
   * @param config The configuration used for controlling the source list
   * @param supplementalStateSuppliers Suppliers of additional states from other source lists, used when running auto advance logic
   */
  constructor(
    root: HTMLElement,
    config: SourceListConfig,
    supplementalStateSuppliers: (() => SourceListState)[],
    editButtonCallback?: (rect: ButtonRect) => void,
    getNumberPreview?: (key: string, time: number) => string | null
  ) {
    this.config = jsonCopy(config);
    this.prefix = getSourceListPrefix(this.config.title);
    this.configStr = JSON.stringify(config);
    this.supplementalStateSuppliers = supplementalStateSuppliers;
    this.getNumberPreview = getNumberPreview;
    this.ROOT = root;
    this.ROOT.classList.add("source-list");

    this.TITLE = document.createElement("div");
    this.ROOT.appendChild(this.TITLE);
    this.TITLE.classList.add("title");
    this.TITLE.innerText = t(config.title);
    this.TITLE.style.left = editButtonCallback === undefined ? "55px" : "30px";
    this.TITLE.style.right = editButtonCallback === undefined ? "55px" : "30px";

    this.EDIT_BUTTON = document.createElement("button");
    this.ROOT.appendChild(this.EDIT_BUTTON);
    this.EDIT_BUTTON.classList.add("edit");
    this.EDIT_BUTTON.title = t("sourceList.editSettings");
    let editIcon = document.createElement("img");
    this.EDIT_BUTTON.appendChild(editIcon);
    editIcon.src = "symbols/morehoriz.svg";
    this.EDIT_BUTTON.hidden = editButtonCallback === undefined;

    this.CLEAR_BUTTON = document.createElement("button");
    this.ROOT.appendChild(this.CLEAR_BUTTON);
    this.CLEAR_BUTTON.classList.add("clear");
    this.CLEAR_BUTTON.title = t("sourceList.clearFields");
    let clearButton = document.createElement("img");
    this.CLEAR_BUTTON.appendChild(clearButton);
    clearButton.src = "symbols/delete.svg";
    this.CLEAR_BUTTON.hidden = editButtonCallback !== undefined;

    this.HELP_BUTTON = document.createElement("button");
    this.ROOT.appendChild(this.HELP_BUTTON);
    this.HELP_BUTTON.classList.add("help");
    this.HELP_BUTTON.title = t("sourceList.help");
    let helpIcon = document.createElement("img");
    this.HELP_BUTTON.appendChild(helpIcon);
    helpIcon.src = "symbols/help.svg";
    this.HELP_BUTTON.hidden = editButtonCallback !== undefined;

    this.LIST = document.createElement("div");
    this.ROOT.appendChild(this.LIST);
    this.LIST.classList.add("list");

    this.HAND_ICON = document.createElement("img");
    this.ROOT.appendChild(this.HAND_ICON);
    this.HAND_ICON.classList.add("hand-icon");
    this.HAND_ICON.src = "symbols/trackpadinput.svg";
    this.updateHandIcon();

    this.DRAG_HIGHLIGHT = document.createElement("div");
    this.ROOT.appendChild(this.DRAG_HIGHLIGHT);
    this.DRAG_HIGHLIGHT.classList.add("drag-highlight");
    this.DRAG_HIGHLIGHT.hidden = true;

    // Summarize config
    this.config.types.forEach((typeConfig) => {
      if (typeConfig.childOf === undefined) {
        typeConfig.sourceTypes.forEach((source) => {
          this.independentAllowedTypes.add(source);
        });
      }
      if (typeConfig.parentKey !== undefined) {
        this.parentKeys.set(typeConfig.key, typeConfig.parentKey);
      }
    });

    // Edit button
    this.EDIT_BUTTON.addEventListener("click", () => {
      let rect = this.EDIT_BUTTON.getBoundingClientRect();
      if (editButtonCallback !== undefined) {
        editButtonCallback({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height
        });
      }
    });
    this.CLEAR_BUTTON.addEventListener("click", () => {
      let rect = this.CLEAR_BUTTON.getBoundingClientRect();
      window.sendMainMessage("source-list-clear-prompt", {
        uuid: this.UUID,
        rect: {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height
        },
        isRtl: document.documentElement.dir === "rtl"
      });
      SourceList.clearPromptCallbacks[this.UUID] = () => {
        delete SourceList.clearPromptCallbacks[this.UUID];
        this.clear();
      };
    });
    this.HELP_BUTTON.addEventListener("click", () => {
      window.sendMainMessage("source-list-help", this.config);
    });

    // Incoming drag handling
    window.addEventListener("drag-update", (event) => {
      let dragData = (event as CustomEvent).detail;
      if ("sourceListUUID" in dragData.data) {
        this.handleItemDrag(dragData);
      } else if ("fields" in dragData.data) {
        this.handleFieldDrag(dragData);
      }
    });

    // Entry dragging support
    let touchDragTimer: ReturnType<typeof setTimeout> | null = null;
    let pointerDownType: string | null = null;
    const cancelTouchDragTimer = () => {
      if (touchDragTimer !== null) {
        clearTimeout(touchDragTimer);
        touchDragTimer = null;
      }
    };
    const startItemDrag = (originX: number, originY: number, currentX: number, currentY: number) => {
      // Find item
      let index = -1;
      Array.from(this.LIST.children).forEach((element, i) => {
        let rect = element.getBoundingClientRect();
        if (originX >= rect.left && originX <= rect.right && originY >= rect.top && originY <= rect.bottom) {
          index = i;
        }
      });
      if (index === -1) return;

      // Update drag item
      while (this.DRAG_ITEM.firstChild) {
        this.DRAG_ITEM.removeChild(this.DRAG_ITEM.firstChild);
      }
      let element = this.LIST.children[index];
      let dragContainer = document.createElement("div");
      dragContainer.style.position = "absolute";
      dragContainer.style.width = element.clientWidth.toString() + "px";
      dragContainer.style.height = "30px";
      dragContainer.style.left = "0px";
      dragContainer.style.right = "auto";
      dragContainer.style.top = "0px";
      dragContainer.style.pointerEvents = "none";
      dragContainer.style.margin = "none";
      dragContainer.style.padding = "none";
      dragContainer.classList.add("source-list");
      let elementClone = element.cloneNode(true) as HTMLElement;
      {
        // Apply icon color
        Array.from(elementClone.getElementsByTagName("object")).forEach((objElement) => {
          const color = objElement.getAttribute("type-color");
          objElement.addEventListener("load", () => {
            if (color !== null && objElement.contentDocument !== null) {
              let svgs = objElement.contentDocument.getElementsByTagName("svg");
              if (svgs.length > 0) {
                svgs[0].style.color = color;
              }
            }
          });
        });
      }
      dragContainer.appendChild(elementClone);
      this.DRAG_ITEM.appendChild(dragContainer);

      // Start drag
      let itemRect = element.getBoundingClientRect();
      window.startDrag(currentX, currentY, currentX - itemRect.left, currentY - itemRect.top, {
        sourceListUUID: this.UUID,
        sourceListConfigStr: this.configStr,
        sourceListIndex: index,
        sourceListIsChild: this.isChild(index),
        sourceListElement: this.LIST,
        sourceListState: this.state
      });
    };
    this.LIST.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      cancelTouchDragTimer();
      this.mouseDownInfo = [event.clientX, event.clientY];
      pointerDownType = event.pointerType;
      if (event.pointerType === "touch") {
        let startX = event.clientX;
        let startY = event.clientY;
        touchDragTimer = setTimeout(() => {
          touchDragTimer = null;
          this.mouseDownInfo = null;
          pointerDownType = null;
          startItemDrag(startX, startY, startX, startY);
        }, 250);
      }
    });
    const cancelPointerDown = () => {
      cancelTouchDragTimer();
      this.mouseDownInfo = null;
      pointerDownType = null;
    };
    this.LIST.addEventListener("pointerup", cancelPointerDown);
    this.LIST.addEventListener("pointercancel", cancelPointerDown);
    this.LIST.addEventListener("pointermove", (event) => {
      if (this.mouseDownInfo === null) return;
      if (pointerDownType === "touch") {
        if (
          Math.abs(event.clientX - this.mouseDownInfo[0]) > 8 ||
          Math.abs(event.clientY - this.mouseDownInfo[1]) > 8
        ) {
          cancelPointerDown();
        }
        return;
      }

      // Start drag
      if (
        Math.abs(event.clientX - this.mouseDownInfo[0]) >= this.DRAG_THRESHOLD_PX ||
        Math.abs(event.clientY - this.mouseDownInfo[1]) >= this.DRAG_THRESHOLD_PX
      ) {
        let [originX, originY] = this.mouseDownInfo;
        this.mouseDownInfo = null;
        pointerDownType = null;
        startItemDrag(originX, originY, event.clientX, event.clientY);
      }
    });

    // Periodic method
    let lastIsDark: boolean | null = null;
    let periodic = () => {
      if (this.stopped) return;

      // Update items when theme changes (some icon colors will change)
      let isDark = isDarkTheme();
      if (isDark !== lastIsDark) {
        lastIsDark = isDark;
        this.updateAllItems();
      }

      // Update value previews
      this.updateAllPreviews();

      window.requestAnimationFrame(periodic);
    };
    window.requestAnimationFrame(periodic);
  }

  setTitle(title: string): void {
    this.TITLE.innerText = title;
  }

  /**
   * Returns the set of item states displayed by the source list.
   * @param onlyDisplayedFields Whether to only include fields that should be rendered
   */
  getState(onlyDisplayedFields = false): SourceListState {
    if (onlyDisplayedFields) {
      let availableFields: boolean[] = [];
      let parentAvailable = false;
      this.state.forEach((item) => {
        let available = this.isFieldAvailable(item);
        let typeConfig = this.config.types.find((typeConfig) => typeConfig.key === item.type);

        if (typeConfig?.parentKey !== undefined) {
          parentAvailable = available;
        }
        if (typeConfig?.childOf !== undefined && parentAvailable !== null) {
          availableFields.push(available && parentAvailable);
        } else {
          availableFields.push(available);
        }
      });
      return this.state.filter((item, index) => item.visible && availableFields[index]);
    } else {
      return this.state;
    }
  }

  setState(state: SourceListState) {
    this.clear();
    state.forEach((itemState) => {
      this.addListItem(itemState);
    });
  }

  getActiveFields(): string[] {
    return this.state.map((item) => item.logKey);
  }

  stop() {
    this.stopped = true;
  }

  /** Removes all items in the source list. */
  clear() {
    this.state = [];
    while (this.LIST.firstChild) {
      this.LIST.removeChild(this.LIST.firstChild);
    }
    this.updateHandIcon();
  }

  /** Call when a new set of log fields may be available. */
  refresh() {
    let displayedFields = this.state.map((item) => item.logKey);
    let currentFields = new Set(window.log.getFieldKeys().filter((field) => displayedFields.includes(field)));
    let structTypes: { [key: string]: string | null } = {};
    let metadataStrings: { [key: string]: string } = {};
    currentFields.forEach((field) => {
      structTypes[field] = window.log.getStructuredType(field);
      metadataStrings[field] = getFieldMetadataWithParent(window.log, field);
    });

    let shouldUpdate = false;
    currentFields.forEach((field) => {
      if (!this.refreshLastFields.has(field)) {
        // New field was added
        shouldUpdate = true;
      }
    });

    if (!shouldUpdate) {
      this.refreshLastFields.forEach((field) => {
        if (!currentFields.has(field)) {
          // Existing field was removed
          shouldUpdate = true;
        }
      });

      if (!shouldUpdate) {
        Object.entries(structTypes).forEach(([key, type]) => {
          if (this.refreshLastStructTypes[key] !== type) {
            // Struct type changed
            shouldUpdate = true;
          }
        });
      }

      if (!shouldUpdate) {
        Object.entries(metadataStrings).forEach(([key, metadata]) => {
          if (this.refreshLastMetadata[key] !== metadata) {
            // Metadata changed
            shouldUpdate = true;
          }
        });
      }
    }

    this.refreshLastFields = currentFields;
    this.refreshLastStructTypes = structTypes;
    this.refreshLastMetadata = metadataStrings;
    if (shouldUpdate) {
      this.updateAllItems();
    }
  }

  /**
   * Updates the display title override for a type in the context menu.
   */
  setTypeTitle(type: string, title?: string) {
    let typeConfig = this.config.types.find((typeConfig) => typeConfig.key === type);
    if (typeConfig === undefined) return;
    typeConfig.title = title;
  }

  /**
   * Updates a set of option values and validates that all items are valid.
   */
  setOptionValues(type: string, option: string, values: string[], titles?: (string | null)[]) {
    let typeConfig = this.config.types.find((typeConfig) => typeConfig.key === type);
    if (typeConfig === undefined) return;
    let optionConfig = typeConfig!.options.find((optionConfig) => optionConfig.key === option);
    if (optionConfig === undefined) return;
    optionConfig.values = values;
    optionConfig.titles = titles;

    // Verify that all items have a valid selection
    this.state.forEach((item, index) => {
      if (item.type === type && !values.includes(item.options[option])) {
        item.options[option] = values[0];
        this.updateItem(this.LIST.children[index] as HTMLElement, item);
      }
    });
  }

  private updateHandIcon() {
    let show = this.LIST.childElementCount === 0;
    this.HAND_ICON.style.transition = show ? "opacity 1s ease-in 1s" : "";
    this.HAND_ICON.style.opacity = show ? "0.15" : "0";
  }

  /**
   * Adds a new field to the list, if the type is valid.
   *
   * @param logKey The key for the field to add
   * @param parentIndex The index of the parent item (optional)
   * @param fallbackLogType Optional log type to use if the field is a not-yet-decoded generated subfield
   */
  addField(logKey: string, parentIndex?: number, fallbackLogType?: string) {
    let logType = window.log.getType(logKey);
    let logTypeString = logType === null ? null : LoggableType[logType];
    let structuredType = window.log.getStructuredType(logKey);
    if (logTypeString === null && structuredType === null && fallbackLogType !== undefined) {
      if (fallbackLogType in LoggableType) {
        logTypeString = fallbackLogType;
      } else {
        structuredType = fallbackLogType;
      }
    }

    // Get memory entry
    let memory: SourceListTypeMemoryEntry | null = null;
    if (
      this.config.typeMemoryId &&
      this.config.typeMemoryId in window.typeMemory &&
      logKey in window.typeMemory[this.config.typeMemoryId]
    ) {
      memory = window.typeMemory[this.config.typeMemoryId][logKey];
    }

    // Get all possible types
    let stateWithSupplemental = this.state.concat(...this.supplementalStateSuppliers.map((func) => func()));
    let possibleTypes: { typeConfig: SourceListTypeConfig; logType: string; uses: number; structured: boolean }[] = [];
    for (let i = 0; i < this.config.types.length; i++) {
      let typeConfig = this.config.types[i];
      if (
        (parentIndex === undefined && typeConfig.childOf !== undefined) || // Not inserting as a child
        (parentIndex !== undefined && !isChildOf(typeConfig, this.parentKeys.get(this.state[parentIndex!].type))) // Type is not the correct parent
      ) {
        continue;
      }
      let finalType = "";
      let structured = false;
      if (structuredType !== null && typeConfig.sourceTypes.includes(structuredType)) {
        finalType = structuredType;
        structured = true;
      } else if (logTypeString !== null && typeConfig.sourceTypes.includes(logTypeString)) {
        finalType = logTypeString;
      }
      if (finalType.length > 0) {
        possibleTypes.push({
          typeConfig: typeConfig,
          logType: finalType,
          uses: stateWithSupplemental.filter((itemState) => itemState.type === typeConfig.key).length,
          structured: structured
        });
      }
    }

    // Filter to structured types if any are available
    if (possibleTypes.some((type) => type.structured)) {
      possibleTypes = possibleTypes.filter((type) => type.structured);
    }

    // Find best type
    if (possibleTypes.length === 0) return;
    if (this.config.autoAdvance === true) {
      possibleTypes.sort((a, b) => a.uses - b.uses);
    }
    let memoryTypeIndex = possibleTypes.findIndex((type) => memory !== null && type.typeConfig.key === memory.type);
    if (memoryTypeIndex !== -1) {
      let memoryType = possibleTypes.splice(memoryTypeIndex, 1)[0];
      possibleTypes.splice(0, 0, memoryType);
    }
    let bestType = possibleTypes[0];

    // Add to list
    let options: { [key: string]: string } = {};
    bestType.typeConfig.options.forEach((optionConfig) => {
      if (this.config.autoAdvance === optionConfig.key) {
        // Select least used value
        let useCounts: { value: string; uses: number }[] = optionConfig.values.map((value) => {
          return {
            value: value,
            uses: stateWithSupplemental.filter(
              (itemState) => optionConfig.key in itemState.options && itemState.options[optionConfig.key] === value
            ).length
          };
        });
        useCounts.sort((a, b) => a.uses - b.uses);
        options[optionConfig.key] = useCounts[0].value;
      } else if (
        memory !== null &&
        optionConfig.key in memory.options &&
        optionConfig.values.includes(memory.options[optionConfig.key])
      ) {
        // Select value from type memory
        options[optionConfig.key] = memory.options[optionConfig.key];
      } else {
        // Select first value
        options[optionConfig.key] = optionConfig.values[0];
      }
    });
    let state: SourceListItemState = {
      type: bestType.typeConfig.key,
      logKey: logKey,
      logType: bestType.logType,
      visible: true,
      options: options
    };
    if (parentIndex !== undefined) {
      let insertIndex = parentIndex! + 1;
      while (insertIndex < this.state.length && this.isChild(insertIndex)) {
        insertIndex++;
      }
      this.addListItem(state, insertIndex);
    } else {
      this.addListItem(state);
    }
  }

  /** Processes a item drag event, including rearranging fields if necessary. */
  private handleItemDrag(dragData: any) {
    let uuid: string = dragData.data.sourceListUUID;
    let configStr: string = dragData.data.sourceListConfigStr;
    if (configStr !== this.configStr) return;
    let startIndex: number = dragData.data.sourceListIndex;
    let childSource: boolean = dragData.data.sourceListIsChild;
    let sourceElement: HTMLElement = dragData.data.sourceListElement;
    let sourceState: SourceListState = dragData.data.sourceListState;
    let end: boolean = dragData.end;
    let x: number = dragData.x;
    let y: number = dragData.y;

    let rootRect = this.ROOT.getBoundingClientRect();
    if (x < rootRect.left || x > rootRect.right || y < rootRect.top || y > rootRect.bottom) {
      this.DRAG_HIGHLIGHT.hidden = true;
      return;
    }

    let isValidTarget = (targetIndex: number) => {
      if (childSource) {
        if (uuid !== this.UUID) return false;

        let sourceParent = startIndex - 1;
        while (sourceParent >= 0 && this.isChild(sourceParent)) {
          sourceParent--;
        }

        let targetParent = targetIndex - 1;
        while (targetParent >= 0 && this.isChild(targetParent)) {
          targetParent--;
        }

        if (sourceParent !== targetParent) return false;
      } else {
        if (targetIndex < this.LIST.childElementCount && this.isChild(targetIndex)) return false;
      }
      return true;
    };

    let closestDist = Infinity;
    let closestIndex = 0;
    Array.from(this.LIST.children).forEach((element, index) => {
      if (!isValidTarget(index)) return;
      let dist = Math.abs(y - element.getBoundingClientRect().top);
      if (dist < closestDist) {
        closestDist = dist;
        closestIndex = index;
      }
    });
    let lastElement = this.LIST.lastElementChild;
    if (lastElement !== null && isValidTarget(this.LIST.childElementCount)) {
      let dist = Math.abs(y - lastElement.getBoundingClientRect().bottom);
      if (dist < closestDist) {
        closestDist = dist;
        closestIndex = this.LIST.childElementCount;
      }
    }

    if (end) {
      this.DRAG_HIGHLIGHT.hidden = true;
      let endIndex = closestIndex;
      let itemCount = 0;
      let i = startIndex;
      if (childSource) {
        itemCount = 1;
      } else {
        while (true) {
          itemCount++;
          if (i + itemCount >= this.state.length || !this.isChild(i + itemCount)) break;
        }
      }

      // Rearrange items
      for (let i = 0; i < itemCount; i++) {
        let state = sourceState[startIndex];
        if (uuid !== this.UUID) {
          sourceElement.removeChild(sourceElement.children[startIndex]);
          sourceState.splice(startIndex, 1);
          this.addListItem(state, endIndex);
          endIndex++;
        } else if (endIndex < startIndex) {
          this.LIST.removeChild(this.LIST.children[startIndex]);
          this.state.splice(startIndex, 1);
          this.addListItem(state, endIndex);
          startIndex++;
          endIndex++;
        } else if (endIndex > startIndex) {
          this.LIST.removeChild(this.LIST.children[startIndex]);
          this.state.splice(startIndex, 1);
          this.addListItem(state, endIndex - 1);
        }
      }
    } else {
      this.DRAG_HIGHLIGHT.hidden = false;
      let highlightY = 0;
      if (this.LIST.childElementCount === 0) {
        highlightY = this.LIST.getBoundingClientRect().top;
      } else if (closestIndex < this.LIST.childElementCount) {
        highlightY = this.LIST.children[closestIndex].getBoundingClientRect().top;
      } else {
        highlightY = this.LIST.children[this.LIST.childElementCount - 1].getBoundingClientRect().bottom;
      }
      highlightY -= this.ROOT.getBoundingClientRect().top;
      highlightY -= 6;
      this.DRAG_HIGHLIGHT.style.left = "0%";
      this.DRAG_HIGHLIGHT.style.top = highlightY.toString() + "px";
      this.DRAG_HIGHLIGHT.style.width = "100%";
      this.DRAG_HIGHLIGHT.style.height = "12px";
    }
  }

  /** Processes a field drag event, including adding a field if necessary. */
  private handleFieldDrag(dragData: any) {
    let end = dragData.end;
    let x = dragData.x;
    let y = dragData.y;
    let draggedFields: string[];
    if (this.config.allowChildrenFromDrag) {
      draggedFields = dragData.data.fields.concat(dragData.data.children);
    } else {
      draggedFields = dragData.data.fields;
    }

    // Exit if out of range
    let listRect = this.ROOT.getBoundingClientRect();
    if (
      listRect.width === 0 ||
      listRect.height === 0 ||
      x < listRect.left ||
      x > listRect.right ||
      y < listRect.top ||
      y > listRect.bottom
    ) {
      this.DRAG_HIGHLIGHT.hidden = true;
      Array.from(this.LIST.children).forEach((element) => {
        element.classList.remove("parent-highlight");
      });
      return;
    }

    // Check pixel ranges
    let parentIndex: number | null = null;
    for (let i = 0; i < this.LIST.childElementCount; i++) {
      let itemRect = this.LIST.children[i].getBoundingClientRect();
      let withinItem = x > itemRect.left && x < itemRect.right && y > itemRect.top && y < itemRect.bottom;
      if (withinItem && this.parentKeys.has(this.state[i].type)) {
        parentIndex = i;
      }
    }

    // Check type validity
    let isTypeValid = (sourceTypes: Set<string>): boolean => {
      return draggedFields.some((field) => {
        let logType = window.log.getType(field);
        let logTypeString = logType === null ? null : LoggableType[logType];
        let structuredType = window.log.getStructuredType(field);
        return (
          (logTypeString !== null && sourceTypes.has(logTypeString)) ||
          (structuredType !== null && sourceTypes.has(structuredType))
        );
      });
    };
    let isTypeValidAsChild = (parentType: string): boolean => {
      let parentKey = this.parentKeys.get(parentType);
      if (parentKey === undefined) return false;
      let childAllowedTypes: Set<string> = new Set();
      this.config.types.forEach((typeConfig) => {
        if (isChildOf(typeConfig, parentKey)) {
          typeConfig.sourceTypes.forEach((type) => childAllowedTypes.add(type));
        }
      });
      return isTypeValid(childAllowedTypes);
    };
    let typeValidAsRoot = isTypeValid(this.independentAllowedTypes);
    let typeValidAsChild = false;
    if (parentIndex !== null) {
      typeValidAsChild = isTypeValidAsChild(this.state[parentIndex!].type);
    }

    // Apply parent highlights
    for (let i = 0; i < this.state.length; i++) {
      if (isTypeValidAsChild(this.state[i].type)) {
        this.LIST.children[i].classList.add("parent-highlight");
      }
    }

    // Add fields and update highlight
    if (end) {
      this.DRAG_HIGHLIGHT.hidden = true;
      if (!typeValidAsChild) parentIndex = null;
      if (parentIndex !== null || typeValidAsRoot) {
        draggedFields.forEach((field) => {
          this.addField(field, parentIndex === null ? undefined : parentIndex);
        });
      }
      Array.from(this.LIST.children).forEach((element) => {
        element.classList.remove("parent-highlight");
      });
    } else if (typeValidAsChild && parentIndex !== null) {
      let top = Math.max(this.LIST.children[parentIndex!].getBoundingClientRect().top - listRect.top, 0);
      let bottom = Math.min(
        this.LIST.children[parentIndex!].getBoundingClientRect().bottom - listRect.top,
        listRect.height
      );
      this.DRAG_HIGHLIGHT.style.left = "0%";
      this.DRAG_HIGHLIGHT.style.top = top.toString() + "px";
      this.DRAG_HIGHLIGHT.style.width = "100%";
      this.DRAG_HIGHLIGHT.style.height = (bottom - top).toString() + "px";
      this.DRAG_HIGHLIGHT.hidden = false;
    } else if (typeValidAsRoot) {
      this.DRAG_HIGHLIGHT.style.left = "0%";
      this.DRAG_HIGHLIGHT.style.top = "0%";
      this.DRAG_HIGHLIGHT.style.width = "100%";
      this.DRAG_HIGHLIGHT.style.height = "100%";
      this.DRAG_HIGHLIGHT.hidden = false;
    } else {
      this.DRAG_HIGHLIGHT.hidden = true;
      Array.from(this.LIST.children).forEach((element) => {
        element.classList.remove("parent-highlight");
      });
    }
  }

  /** Update all items to match the current state. */
  private updateAllItems() {
    let count = Math.min(this.state.length, this.LIST.childElementCount);
    for (let i = 0; i < count; i++) {
      this.updateItem(this.LIST.children[i] as HTMLElement, this.state[i]);
    }
  }

  /** Update the preview values of all items. */
  private updateAllPreviews() {
    let count = Math.min(this.state.length, this.LIST.childElementCount);
    for (let i = 0; i < count; i++) {
      this.updatePreview(this.LIST.children[i] as HTMLElement, this.state[i]);
    }
  }

  /** Make a list item element and inserts it into the list. */
  private addListItem(state: SourceListItemState, insertIndex?: number) {
    let item = this.ITEM_TEMPLATE.cloneNode(true) as HTMLElement;
    Array.from(item.getElementsByTagName("object")).forEach((objElement) => {
      // Add a persistent load listener to re-apply the correct color.
      // This is necessary because Safari may unload and reload the SVG when
      // the element is detached or hidden (e.g. switching tabs).
      objElement.addEventListener("load", () => {
        let color = objElement.getAttribute("type-color");
        if (color !== null && objElement.contentDocument !== null) {
          let svgs = objElement.contentDocument.getElementsByTagName("svg");
          if (svgs.length > 0) {
            svgs[0].style.color = color;
          }
        }
      });
    });

    if (insertIndex === undefined) {
      this.LIST.appendChild(item);
      this.state.push(state);
    } else {
      this.LIST.insertBefore(item, this.LIST.children[insertIndex!]);
      this.state.splice(insertIndex, 0, state);
    }
    this.updateItem(item, state);
    this.updateHandIcon();

    // Check if child type
    let typeConfig = this.config.types.find((typeConfig) => typeConfig.key === state.type);
    let isChild = typeConfig !== undefined && typeConfig.childOf !== undefined;

    // Type controls
    let typeButton = item.getElementsByClassName("type")[0] as HTMLButtonElement;
    typeButton.title = t("sourceList.editConfig");
    let typeNameElement = item.getElementsByClassName("type-name")[0] as HTMLElement;
    let promptType = (rect: ButtonRect) => {
      let index = Array.from(this.LIST.children).indexOf(item);
      let currentState = this.state[index];
      let parentIndex: number | undefined = undefined;
      let parentKey: string | undefined = undefined;
      if (isChild) {
        let searchParentIndex = index - 1;
        while (searchParentIndex >= 0 && this.isChild(searchParentIndex)) {
          searchParentIndex--;
        }
        if (searchParentIndex >= 0) {
          parentIndex = searchParentIndex;
          parentKey = this.parentKeys.get(this.state[searchParentIndex].type);
        }
      }

      // Compute compatible related fields for replace and add actions
      let currentTypeConfig = this.config.types.find((typeConfig) => typeConfig.key === currentState.type);
      let allowedAddSourceTypes = new Set<string>();
      this.config.types.forEach((typeConfig) => {
        if (isChild ? isChildOf(typeConfig, parentKey) : typeConfig.childOf === undefined) {
          typeConfig.sourceTypes.forEach((sourceType) => allowedAddSourceTypes.add(sourceType));
        }
      });
      let existingKeys = new Set<string>();
      if (isChild && parentIndex !== undefined) {
        let i = parentIndex + 1;
        while (i < this.state.length && this.isChild(i)) {
          existingKeys.add(this.state[i].logKey);
          i++;
        }
      } else {
        this.state.forEach((itemState, i) => {
          if (!this.isChild(i)) existingKeys.add(itemState.logKey);
        });
      }

      let relatedKeys = getRelatedFieldKeys(window.log, currentState.logKey);
      let relatedReplaceKeys: string[] = [];
      let relatedAddKeys: string[] = [];
      relatedKeys.forEach((candidate) => {
        let candidateLogType = window.log.getType(candidate);
        let candidateLogTypeString = candidateLogType === null ? null : LoggableType[candidateLogType];
        let candidateStructuredType = window.log.getStructuredType(candidate);
        let isPendingGenerated = candidateLogTypeString === null && candidateStructuredType === null;

        let compatibleForReplace =
          currentTypeConfig !== undefined &&
          (isPendingGenerated
            ? currentTypeConfig.sourceTypes.includes(currentState.logType)
            : (candidateStructuredType !== null && currentTypeConfig.sourceTypes.includes(candidateStructuredType)) ||
              (candidateLogTypeString !== null && currentTypeConfig.sourceTypes.includes(candidateLogTypeString)));
        if (compatibleForReplace) {
          relatedReplaceKeys.push(candidate);
        }

        let compatibleForAdd = isPendingGenerated
          ? allowedAddSourceTypes.has(currentState.logType)
          : (candidateStructuredType !== null && allowedAddSourceTypes.has(candidateStructuredType)) ||
            (candidateLogTypeString !== null && allowedAddSourceTypes.has(candidateLogTypeString));
        if (compatibleForAdd && !existingKeys.has(candidate)) {
          relatedAddKeys.push(candidate);
        }
      });

      window.sendMainMessage("source-list-type-prompt", {
        uuid: this.UUID,
        config: this.config,
        state: currentState,
        parentKey: parentKey,
        canShowInSidebar: this.isFieldAvailable(currentState),
        relatedReplaceKeys: relatedReplaceKeys,
        relatedAddKeys: relatedAddKeys,
        rect: rect,
        isRtl: document.documentElement.dir === "rtl"
      });
      let originalType = currentState.type;
      SourceList.typePromptCallbacks[this.UUID] = (newState) => {
        delete SourceList.typePromptCallbacks[this.UUID];
        delete SourceList.relatedPromptCallbacks[this.UUID];
        let index = Array.from(this.LIST.children).indexOf(item);
        if (index === -1) return;
        this.state[index] = newState;
        this.updateItem(item, newState);

        if (!isChild) {
          let originalParentKey = this.config.types.find((typeConfig) => typeConfig.key === originalType)?.parentKey;
          let newParentKey = this.config.types.find((typeConfig) => typeConfig.key === newState.type)?.parentKey;
          if (originalParentKey !== newParentKey) {
            // Changed parent key, remove incompatible children
            let childIndex = index + 1;
            while (childIndex < this.state.length && this.isChild(childIndex)) {
              let childTypeConfig = this.config.types.find(
                (typeConfig) => typeConfig.key === this.state[childIndex].type
              );
              if (childTypeConfig === undefined || !isChildOf(childTypeConfig, newParentKey)) {
                this.state.splice(childIndex, 1);
                this.LIST.removeChild(this.LIST.children[childIndex]);
                this.updateHandIcon();
              } else {
                childIndex++;
              }
            }
          }
        }
      };
      SourceList.relatedPromptCallbacks[this.UUID] = (action, keys) => {
        delete SourceList.typePromptCallbacks[this.UUID];
        delete SourceList.relatedPromptCallbacks[this.UUID];
        let index = Array.from(this.LIST.children).indexOf(item);
        if (index === -1 || keys.length === 0) return;

        if (action === "replace") {
          let newKey = keys[0];
          let itemState = this.state[index];
          itemState.logKey = newKey;
          let typeConfig = this.config.types.find((typeConfig) => typeConfig.key === itemState.type);
          if (typeConfig !== undefined) {
            let newStructuredType = window.log.getStructuredType(newKey);
            let newLogType = window.log.getType(newKey);
            let newLogTypeString = newLogType === null ? null : LoggableType[newLogType];
            if (newStructuredType !== null && typeConfig.sourceTypes.includes(newStructuredType)) {
              itemState.logType = newStructuredType;
            } else if (newLogTypeString !== null && typeConfig.sourceTypes.includes(newLogTypeString)) {
              itemState.logType = newLogTypeString;
            }
          }
          this.updateItem(item, itemState);
        } else if (action === "add") {
          let targetParentIndex: number | undefined = undefined;
          if (isChild) {
            let searchParentIndex = index - 1;
            while (searchParentIndex >= 0 && this.isChild(searchParentIndex)) {
              searchParentIndex--;
            }
            if (searchParentIndex >= 0) {
              targetParentIndex = searchParentIndex;
            }
          }
          let fallbackType = this.state[index].logType;
          keys.forEach((key) => {
            this.addField(key, targetParentIndex, fallbackType);
          });
        }
      };
    };
    typeButton.addEventListener("click", () => {
      let rect = typeButton.getBoundingClientRect();
      promptType({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height
      });
    });
    item.addEventListener("contextmenu", (event) => {
      this.mouseDownInfo = null; // Prevent dragging
      promptType({
        x: event.clientX,
        y: event.clientY,
        width: 0,
        height: 0
      });
    });

    // Hide button
    let keyContainer = item.getElementsByClassName("key-container")[0] as HTMLElement;
    let hideButton = item.getElementsByClassName("hide")[0] as HTMLButtonElement;
    let toggleHidden = () => {
      let index = Array.from(this.LIST.children).indexOf(item);
      let newVisible = !this.state[index].visible;
      this.state[index].visible = newVisible;
      this.updateItem(item, this.state[index]);
      if (!isChild) {
        // Parent toggles its children to match
        let searchIndex = index + 1;
        while (searchIndex < this.state.length) {
          if (!this.isChild(searchIndex)) break;
          this.state[searchIndex].visible = newVisible;
          this.updateItem(this.LIST.children[searchIndex] as HTMLElement, this.state[searchIndex]);
          searchIndex++;
        }
      } else if (newVisible) {
        // Making a child visible forces the parent to be visible
        let parentIndex = index - 1;

        // Traverse upwards until we find the non-child item (the parent)
        while (parentIndex >= 0 && this.isChild(parentIndex)) {
          parentIndex--;
        }

        // If the parent exists and is currently hidden, make it visible
        if (parentIndex >= 0 && !this.state[parentIndex].visible) {
          this.state[parentIndex].visible = true;
          this.updateItem(this.LIST.children[parentIndex] as HTMLElement, this.state[parentIndex]);
        }
      }
    };
    hideButton.addEventListener("click", (event) => {
      event.preventDefault();
      toggleHidden();
    });
    let lastClick = 0;
    [typeNameElement, keyContainer].forEach((element) =>
      element.addEventListener("click", () => {
        let now = new Date().getTime();
        if (now - lastClick < 400) {
          toggleHidden();
          lastClick = 0;
        } else {
          lastClick = now;
        }
      })
    );

    // Child formatting
    if (isChild) {
      item.classList.add("child");
    }

    // Remove button
    let removeButton = item.getElementsByClassName("remove")[0] as HTMLButtonElement;
    removeButton.title = t("sourceList.removeField");
    let removeIcon = removeButton.firstElementChild as HTMLElement;
    removeButton.addEventListener("click", () => {
      let index = Array.from(this.LIST.children).indexOf(item);
      let removeCount = 0;
      while (index + removeCount < this.state.length) {
        removeCount++;
        if (isChild || !this.isChild(index + removeCount)) break;
      }
      this.state.splice(index, removeCount);
      for (let i = 0; i < removeCount; i++) {
        this.LIST.removeChild(this.LIST.children[index]);
      }
      this.updateHandIcon();
    });
    return item;
  }

  /**
   * Updates a list item to match the item state.
   *
   * @param item The HTML element to update
   * @param state The desired display state
   */
  private updateItem(item: HTMLElement, state: SourceListItemState) {
    let typeConfig = this.config.types.find((typeConfig) => typeConfig.key === state.type);
    if (typeConfig === undefined) throw 'Unknown type "' + state.type + '"';

    // Update type icon
    let typeIconVisible = item.getElementsByTagName("object")[0] as HTMLObjectElement;
    let typeIconHidden = item.getElementsByTagName("object")[1] as HTMLObjectElement;
    if (typeIconVisible.classList.contains("hidden")) {
      let temp = typeIconVisible;
      typeIconVisible = typeIconHidden;
      typeIconHidden = temp;
    }
    let color: string;
    const isDark = isDarkTheme();
    let optionColor = typeConfig.color.startsWith("#") ? undefined : state.options[typeConfig.color];
    if (typeConfig.color.startsWith("#")) {
      if (isDark && typeConfig.darkColor !== undefined) {
        color = typeConfig.darkColor;
      } else {
        color = typeConfig.color;
      }
    } else if (optionColor !== undefined && optionColor.startsWith("#")) {
      color = optionColor;
    } else {
      if (isDark) {
        color = "#ffffff";
      } else {
        color = "#000000";
      }
    }
    color = ensureThemeContrast(color);
    typeIconVisible.setAttribute("type-color", color);
    typeIconHidden.setAttribute("type-color", color);

    let dataPath = "symbols/sourceList/" + typeConfig.symbol + ".svg";
    if (dataPath !== typeIconVisible.getAttribute("data")) {
      // Load new image on hidden icon
      typeIconHidden.data = dataPath;
      typeIconHidden.addEventListener(
        "load",
        () => {
          if (typeIconHidden.contentDocument) {
            typeIconHidden.classList.remove("hidden");
            typeIconVisible.classList.add("hidden");
          }
        },
        { once: true }
      );
    } else if (typeIconVisible.contentDocument !== null) {
      // Replace color on visible icon
      let svgs = typeIconVisible.contentDocument.getElementsByTagName("svg");
      if (svgs.length > 0) {
        svgs[0].style.color = color;
      }
    }

    // Update type name
    let typeNameComponents: string[] = [];
    if (typeConfig.showInTypeName) {
      typeNameComponents.push(tType(this.prefix, typeConfig.key));
    }
    typeConfig.options.forEach((optionConfig) => {
      if (optionConfig.showInTypeName) {
        let valueKey = state.options[optionConfig.key];
        let index = optionConfig.values.indexOf(valueKey);
        if (index !== -1) {
          if (optionConfig.titles && optionConfig.titles[index]) {
            typeNameComponents.push(optionConfig.titles[index] as string);
          } else {
            typeNameComponents.push(tValue(this.prefix, typeConfig.key, optionConfig.key, valueKey));
          }
        }
      }
    });
    let typeNameElement = item.getElementsByClassName("type-name")[0] as HTMLElement;
    typeNameElement.innerText =
      typeNameComponents.length > 0
        ? t("sourceList.typeName", { name: typeNameComponents.join(t("sourceList.typeNameSeparator")) })
        : "";

    // Update log key
    let keyContainer = item.getElementsByClassName("key-container")[0] as HTMLElement;
    let keySpan = keyContainer.firstElementChild as HTMLElement;
    keySpan.innerText = state.alias ?? state.logKey;
    keySpan.style.textDecoration = this.isFieldAvailable(state) ? "" : "line-through";
    let metadata = formatMetadataString(getFieldMetadataWithParent(window.log, state.logKey));
    keyContainer.title = metadata.length > 0 ? state.logKey + "\n\n" + metadata : state.logKey;

    // Update type width, cloning to a new node in case the controls aren't visible
    let mockTypeName = typeNameElement.cloneNode(true) as HTMLElement;
    let mockSourceContainer = document.createElement("div");
    mockSourceContainer.classList.add("source-list");
    mockSourceContainer.appendChild(mockTypeName);
    document.body.appendChild(mockSourceContainer);
    let typeNameWidth = mockTypeName.clientWidth;
    if (typeNameWidth > 0) typeNameWidth += 3; //Add extra margin after colon
    document.body.removeChild(mockSourceContainer);
    keyContainer.style.setProperty("--type-width", typeNameWidth.toString() + "px");

    // Update hide button
    let hideButton = item.getElementsByClassName("hide")[0] as HTMLButtonElement;
    let hideIcon = hideButton.firstElementChild as HTMLImageElement;
    hideIcon.src = "symbols/" + (state.visible ? "visibility.svg" : "visibilityoff.svg");
    let titleText = state.visible ? t("sourceList.hideField") : t("sourceList.showField");
    hideButton.title = titleText;
    if (state.visible) {
      item.classList.remove("hidden");
    } else {
      item.classList.add("hidden");
    }

    // Save to memory
    if (this.config.typeMemoryId !== undefined) {
      if (!(this.config.typeMemoryId in window.typeMemory)) {
        window.typeMemory[this.config.typeMemoryId] = {};
      }
      window.typeMemory[this.config.typeMemoryId][state.logKey] = { type: state.type, options: state.options };
    }
  }

  private isChild(index: number) {
    if (index < 0 || index >= this.state.length) return false;
    let typeConfig = this.config.types.find((typeConfig) => typeConfig.key === this.state[index].type);
    return typeConfig !== undefined && typeConfig.childOf !== undefined;
  }

  private isFieldAvailable(item: SourceListItemState): boolean {
    let fieldType = window.log.getType(item.logKey);
    let fieldStructuredType = window.log.getStructuredType(item.logKey);
    return (fieldType !== null && LoggableType[fieldType] === item.logType) || fieldStructuredType === item.logType;
  }

  /**
   * Updates the preview value of an item.
   *
   * @param item The HTML element to update
   * @param state The associated item state
   */
  private updatePreview(item: HTMLElement, state: SourceListItemState) {
    let time = window.selection.getRenderTime();
    let valueSymbol = item.getElementsByClassName("value-symbol")[0] as HTMLElement;
    let valueText = item.getElementsByClassName("value")[0] as HTMLElement;
    let typeConfig = this.config.types.find((typeConfig) => typeConfig.key === state.type);

    // Get text
    let text: string | null = null;
    if (this.isFieldAvailable(state) && time !== null) {
      let logType = window.log.getType(state.logKey);
      let structuredType = window.log.getStructuredType(state.logKey);
      if (logType !== null) {
        let value: any = null;
        if (logType === LoggableType.Number && this.getNumberPreview !== undefined) {
          text = this.getNumberPreview(state.logKey, time);
        } else if (logType !== LoggableType.Empty) {
          value = getOrDefault(window.log, state.logKey, logType, time, null);
        }
        if (value !== null || logType === LoggableType.Empty) {
          if (typeConfig?.previewType !== undefined) {
            if (typeConfig?.previewType !== null) {
              let numberRotationUnits: "radians" | "degrees" = "radians";
              if ("units" in state.options) {
                numberRotationUnits = state.options.units === "degrees" ? "degrees" : "radians";
              }
              // The number in each value is isolated so that a minus sign or attached
              // symbol cannot be reordered away from its digits, while a unit written as a
              // separate word still flows with the interface direction
              let metersText = (meters: number) =>
                isolateValue(t("units.values.meters", { value: formatNumber(meters, 3) }));
              let degreesText = (radians: number) =>
                isolateValue(
                  t("units.values.degrees", { value: formatNumber(Units.convert(radians, "radians", "degrees"), 2) })
                );
              let metersPerSecondText = (metersPerSecond: number) =>
                isolateValue(t("units.values.metersPerSecond", { value: formatNumber(metersPerSecond, 2) }));
              let degreesPerSecondText = (radiansPerSecond: number) =>
                isolateValue(
                  t("units.values.degreesPerSecond", {
                    value: formatNumber(Units.convert(radiansPerSecond, "radians", "degrees"), 2)
                  })
                );

              let poseStrings: string[] = [];
              if (typeConfig?.previewType === "ModuleVelocities") {
                let moduleVelocities = grabModuleVelocities(window.log, state.logKey, time, undefined, this.UUID);
                moduleVelocities.forEach((state) => {
                  poseStrings.push(
                    t("sourceList.previews.moduleVelocities", {
                      speed: metersPerSecondText(state.velocity),
                      angle: degreesText(state.angle)
                    })
                  );
                });
              } else if (typeConfig?.previewType === "RobotVelocities") {
                let robotVelocities = grabRobotVelocities(window.log, state.logKey, time, this.UUID);
                poseStrings.push(
                  t("sourceList.previews.robotVelocities", {
                    vx: metersPerSecondText(robotVelocities.vx),
                    vy: metersPerSecondText(robotVelocities.vy),
                    omega: degreesPerSecondText(robotVelocities.omega)
                  })
                );
              } else {
                let poses = grabPosesAuto(
                  window.log,
                  state.logKey,
                  state.logType,
                  time,
                  this.UUID,
                  numberRotationUnits
                );
                poseStrings = poses.map((annotatedPose) => {
                  switch (typeConfig?.previewType) {
                    case "Rotation2d": {
                      return t("sourceList.previews.rotation2d", {
                        rotation: degreesText(rotation3dTo2d(annotatedPose.pose.rotation))
                      });
                    }
                    case "Translation2d": {
                      return t("sourceList.previews.translation2d", {
                        x: metersText(annotatedPose.pose.translation[0]),
                        y: metersText(annotatedPose.pose.translation[1])
                      });
                    }
                    case "Pose2d":
                    case "Transform2d": {
                      return t("sourceList.previews.pose2d", {
                        x: metersText(annotatedPose.pose.translation[0]),
                        y: metersText(annotatedPose.pose.translation[1]),
                        rotation: degreesText(rotation3dTo2d(annotatedPose.pose.rotation))
                      });
                    }
                    case "Rotation3d": {
                      let rpy = rotation3dToRPY(annotatedPose.pose.rotation);
                      return t("sourceList.previews.rotation3d", {
                        roll: degreesText(rpy[0]),
                        pitch: degreesText(rpy[1]),
                        yaw: degreesText(rpy[2])
                      });
                    }
                    case "Translation3d": {
                      return t("sourceList.previews.translation3d", {
                        x: metersText(annotatedPose.pose.translation[0]),
                        y: metersText(annotatedPose.pose.translation[1]),
                        z: metersText(annotatedPose.pose.translation[2])
                      });
                    }
                    case "Pose3d": {
                      let rpy = rotation3dToRPY(annotatedPose.pose.rotation);
                      return t("sourceList.previews.pose3d", {
                        x: metersText(annotatedPose.pose.translation[0]),
                        y: metersText(annotatedPose.pose.translation[1]),
                        z: metersText(annotatedPose.pose.translation[2]),
                        roll: degreesText(rpy[0]),
                        pitch: degreesText(rpy[1]),
                        yaw: degreesText(rpy[2])
                      });
                    }
                    default: {
                      return "";
                    }
                  }
                });
              }

              // Isolate each component so that bidi reordering cannot separate a label
              // from its value, or a value from its unit
              poseStrings = poseStrings.map(isolateListComponents);
              if (poseStrings.length === 1) {
                text = poseStrings[0];
              } else if (poseStrings.length === 0) {
                text = t("sourceList.noValues");
              } else {
                let countText = t("sourceList.values", { count: poseStrings.length });
                let arrayText =
                  "[" + poseStrings.map((str) => "(" + str + ")").join(t("sourceList.arrayListSeparator")) + "]";
                // The array flows in the interface direction so that a single pose and an
                // array of poses are read in the same order
                text = t("sourceList.arraySummary", {
                  count: isolateAuto(countText),
                  values: isolateRtl(arrayText)
                });
              }
            }
          } else if (structuredType === "Mechanism2d") {
            let mechanismState = getMechanismState(window.log, state.logKey, time);
            if (mechanismState !== null) {
              let count = mechanismState.lines.length;
              text = t("sourceList.segments", { count: count });
            }
          } else if (structuredType === "Alerts") {
            let dsCounts = getDSAlertCounts(window.log, state.logKey, time);
            let errorCount: number =
              getOrDefault(window.log, state.logKey + "/errors", LoggableType.StringArray, time, []).length +
              dsCounts.error;
            let warningCount: number =
              getOrDefault(window.log, state.logKey + "/warnings", LoggableType.StringArray, time, []).length +
              dsCounts.warning;
            let infoCount: number =
              getOrDefault(window.log, state.logKey + "/infos", LoggableType.StringArray, time, []).length +
              dsCounts.info;
            let highText = t("sourceList.alertsHigh", { count: errorCount });
            let mediumText = t("sourceList.alertsMedium", { count: warningCount });
            let lowText = t("sourceList.alertsLow", { count: infoCount });
            text = isolateListComponents(
              t("sourceList.alerts", {
                high: highText,
                medium: mediumText,
                low: lowText
              })
            );
          } else if (structuredType === "Scheduler") {
            let commandCount: number = getOrDefault(
              window.log,
              state.logKey + "/runningCount",
              LoggableType.Number,
              time,
              0
            );
            text = t("sourceList.commands", { count: commandCount });
          } else if (
            logType === LoggableType.BooleanArray ||
            logType === LoggableType.NumberArray ||
            logType === LoggableType.StringArray
          ) {
            let countText = t("sourceList.values", { count: value.length });
            let arrayText = getLogValueText(value, logType, true);
            // Raw log values keep their own direction, which leaves them left-to-right to
            // match the table view, the exported CSV, and the source code they came from
            text = t("sourceList.arraySummary", {
              count: isolateAuto(countText),
              values: isolateAuto(arrayText)
            });
          } else {
            text = getLogValueText(value, logType, true);
          }
        }
      }
    }

    // Update state
    valueSymbol.hidden = text === null;
    valueText.hidden = text === null;
    item.style.height = valueSymbol.hidden ? "30px" : "50px";
    if (text !== null && text !== valueText.innerText) {
      valueText.innerText = text;
    }
  }
}

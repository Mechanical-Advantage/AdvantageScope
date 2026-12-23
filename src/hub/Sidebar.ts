// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { IS_LITE } from "../shared/buildConstants";
import { SidebarState } from "../shared/HubState";
import LogFieldTree from "../shared/log/LogFieldTree";
import LoggableType from "../shared/log/LoggableType";
import { getChildLogExtension, getRelatedFieldKeys, getRelatedTreePaths, isChildLog } from "../shared/log/LogKeyUtils";
import { formatMetadataString, getOrDefault, searchFields, TYPE_KEY } from "../shared/log/LogUtil";
import { isMetadataKey, isMetadataTreePath } from "../shared/log/RobotState";
import { SelectionMode } from "../shared/Selection";
import { arraysEqual, formatNumberAuto, htmlEncode, isDarkTheme, setsEqual } from "../shared/util";
import CustomSchemas from "./dataSources/schema/CustomSchemas";

export default class Sidebar {
  private DEFAULT_SIDEBAR_WIDTH = 300;

  private SIDEBAR = document.getElementsByClassName("side-bar")[0] as HTMLElement;
  private SIDEBAR_HANDLE = document.getElementsByClassName("side-bar-handle")[0] as HTMLElement;
  private SIDEBAR_SHADOW = document.getElementsByClassName("side-bar-shadow")[0] as HTMLElement;
  private SIDEBAR_TITLE = document.getElementsByClassName("side-bar-title")[0] as HTMLElement;
  private SEARCH_INPUT = document.getElementsByClassName("side-bar-search")[0] as HTMLInputElement;
  private TUNING_BUTTON = document.getElementsByClassName("side-bar-tuning-button")[0] as HTMLButtonElement;
  private FIELD_LIST = document.getElementById("fieldList") as HTMLElement;
  private ICON_TEMPLATES = document.getElementById("fieldItemIconTemplates") as HTMLElement;
  private DRAG_ITEM = document.getElementById("dragItem") as HTMLElement;

  private SEARCH_RESULTS = document.getElementsByClassName("search-results")[0] as HTMLElement;

  private MERGED_KEY = "Log";
  private KNOWN_KEYS = [
    "DriverStation",
    "NetworkTables",
    "RealOutputs",
    "ReplayOutputs",
    "SystemStats",
    "PowerDistribution",
    "Tunables",
    "Tuning",
    "TunableInputs",
    "NetworkInputs",
    "DashboardInputs",
    "RadioStatus",
    "Timestamp",
    "AdvantageKit",
    "DS",
    "NT",
    "NTConnection",
    "messages",
    "systemTime",
    "DSLog",
    "DSEvents"
  ];
  private HIDDEN_KEYS = [".schema"];
  private INDENT_SIZE_PX = 20;
  private FIELD_DRAG_THRESHOLD_PX = 3;
  private VALUE_WIDTH_MARGIN_PX = 12;

  private getFilenames: () => string[];
  private sidebarHandleActive = false;
  private sidebarWidth = this.DEFAULT_SIDEBAR_WIDTH;
  private fieldCount = 0;
  private isTuningMode = false;
  private lastFieldKeys: string[] = [];
  private currentTree: { [id: string]: LogFieldTree } = {};
  private treeRootPrefix = "";
  private expandedFields = new Set<string>();
  private activeFields = new Set<string>();
  private activeFieldCallbacks: (() => void)[] = [];
  private updateTypeWarningCallbacks: (() => void)[] = [];
  private updateValueCallbacks: ((time: number | null) => void)[] = [];
  private selectGroup: string[] = [];
  private selectGroupUpdateCallbacks: (() => void)[] = [];
  private searchKey: string | null = null;
  private searchTargetIsPath = false;
  private searchMatched = false;
  private pendingJumpTarget: { key: string; isTreePath: boolean; timeout: ReturnType<typeof setTimeout> } | null = null;
  private searchExpandCallbacks: (() => void)[] = [];
  private searchHoveredIndex: number | null = null;
  private searchResults: string[] = [];
  private setTuningModeActiveCallbacks: ((active: boolean) => void)[] = [];
  private tuningModePublishCallbacks: (() => void)[] = [];
  private tuningValueCache: { [key: string]: string } = {};
  private updateMetadataCallbacks: (() => void)[] = [];
  private updateLoadingCallbacks: ((loadingFields: Set<string>) => void)[] = [];
  private cancelActiveTouchDrag: (() => void) | null = null;

  constructor(getFilenames: () => string[]) {
    this.getFilenames = getFilenames;

    // Set up handle for resizing
    let enableIframes = (enabled: boolean) => {
      Array.from(document.getElementsByTagName("iframe")).forEach((iframe) => {
        iframe.style.pointerEvents = enabled ? "initial" : "none";
      });
    };
    let sidebarHandlePointerId: number | null = null;
    let sidebarHandleStartX = 0;
    let sidebarHandleMoved = false;
    let lastClick = 0;
    this.SIDEBAR_HANDLE.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      this.sidebarHandleActive = true;
      sidebarHandlePointerId = event.pointerId;
      sidebarHandleStartX = event.clientX;
      sidebarHandleMoved = false;
      this.SIDEBAR_HANDLE.setPointerCapture(event.pointerId);
      document.body.style.cursor = "col-resize";
      enableIframes(false);
    });
    this.SIDEBAR_HANDLE.addEventListener("pointermove", (event) => {
      if (!this.sidebarHandleActive || event.pointerId !== sidebarHandlePointerId) return;
      const moveThreshold = event.pointerType === "touch" ? 6 : 2;
      if (!sidebarHandleMoved && Math.abs(event.clientX - sidebarHandleStartX) < moveThreshold) return;
      sidebarHandleMoved = true;

      let width = document.documentElement.dir === "rtl" ? window.innerWidth - event.clientX : event.clientX;
      if (width > 500) width = 500;
      if (width >= 80 && width < 160) width = 160;
      if (width < 80) {
        if (this.sidebarWidth > 0) {
          width = 0;
        } else {
          width = this.sidebarWidth;
        }
      }
      this.sidebarWidth = width;
      this.updateWidth();
    });
    const endSidebarHandle = (event: PointerEvent) => {
      if (!this.sidebarHandleActive || event.pointerId !== sidebarHandlePointerId) return;
      this.sidebarHandleActive = false;
      sidebarHandlePointerId = null;
      if (this.SIDEBAR_HANDLE.hasPointerCapture(event.pointerId)) {
        this.SIDEBAR_HANDLE.releasePointerCapture(event.pointerId);
      }
      document.body.style.cursor = "initial";
      enableIframes(true);

      if (!sidebarHandleMoved && event.type === "pointerup") {
        if (event.pointerType === "touch" && this.sidebarWidth <= 0) {
          this.toggleVisible();
          lastClick = 0;
        } else {
          let now = new Date().getTime();
          if (now - lastClick < 400) {
            this.toggleVisible();
            lastClick = 0;
          } else {
            lastClick = now;
          }
        }
      }
    };
    this.SIDEBAR_HANDLE.addEventListener("pointerup", endSidebarHandle);
    this.SIDEBAR_HANDLE.addEventListener("pointercancel", endSidebarHandle);
    this.updateWidth();

    // Set up shadow when scrolling
    this.SIDEBAR.addEventListener("scroll", () => {
      this.SIDEBAR_SHADOW.style.opacity = this.SIDEBAR.scrollTop === 0 ? "0" : "1";
      this.cancelActiveTouchDrag?.();
    });
    window.addEventListener("drag-update", (event) => {
      if ((event as CustomEvent).detail.end) {
        this.SIDEBAR.style.overflow = "";
      }
    });

    // Menu bar
    let menuBar = document.getElementsByClassName("title-bar-menu")[0] as HTMLElement;
    Array.from(menuBar.getElementsByTagName("button")).forEach((button, index) => {
      let active = false;
      button.addEventListener("click", () => {
        if (active && !IS_LITE) {
          active = false;
          window.sendMainMessage("close-app-menu", {
            index: index
          });
        } else {
          active = true;
          let rect = button.getBoundingClientRect();
          window.sendMainMessage("open-app-menu", {
            index: index,
            isRtl: document.documentElement.dir === "rtl",
            rect: {
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height
            }
          });
        }
      });
      button.addEventListener("mouseleave", () => {
        active = false;
      });
    });

    // Search controls
    let searchInputFocused = false;
    this.SEARCH_INPUT.addEventListener("focus", () => (searchInputFocused = true));
    this.SEARCH_INPUT.addEventListener("blur", () => (searchInputFocused = false));
    this.SEARCH_INPUT.addEventListener("input", () => {
      this.updateSearchResults();
    });
    this.SIDEBAR.addEventListener("scroll", () => {
      if (this.SIDEBAR.scrollTop > 50 && searchInputFocused) {
        this.SEARCH_INPUT.blur();
      }
    });
    let lastInputRectBottom: number | null = null;
    let lastInputRectWidth: number | null = null;
    let searchPeriodic = () => {
      let inputRect = this.SEARCH_INPUT.getBoundingClientRect();
      if (inputRect.bottom !== lastInputRectBottom) {
        lastInputRectBottom = inputRect.bottom;
        this.SEARCH_RESULTS.style.top = inputRect.bottom.toString() + "px";
      }
      if (inputRect.width !== lastInputRectWidth) {
        lastInputRectWidth = inputRect.width;
        this.SEARCH_RESULTS.style.minWidth = inputRect.width.toString() + "px";
      }
      let hidden =
        !searchInputFocused || this.SEARCH_INPUT.value.length === 0 || this.SEARCH_RESULTS.childElementCount === 0;
      if (hidden !== this.SEARCH_RESULTS.hidden) {
        if (hidden && !this.SEARCH_RESULTS.hidden) {
          this.SEARCH_RESULTS.scrollTop = 0;
          this.searchHoveredIndex = null;
          this.updateSearchHovered(false);
        }
        this.SEARCH_RESULTS.hidden = hidden;
      }
    };
    this.SEARCH_INPUT.addEventListener("keydown", (event) => {
      const resultsCount = this.SEARCH_RESULTS.children.length;
      if (event.code === "ArrowDown") {
        if (this.searchHoveredIndex === null || this.searchHoveredIndex >= resultsCount) {
          this.searchHoveredIndex = 0;
        } else if (this.searchHoveredIndex < resultsCount - 1) {
          this.searchHoveredIndex++;
        }
        this.updateSearchHovered(true);
      } else if (event.code === "ArrowUp") {
        if (this.searchHoveredIndex === null || this.searchHoveredIndex >= resultsCount) {
          this.searchHoveredIndex = 0;
        } else if (this.searchHoveredIndex > 0) {
          this.searchHoveredIndex--;
        }
        this.updateSearchHovered(true);
      } else if (event.code === "Enter") {
        this.runSearch();
      }
    });

    // Tuning button
    this.TUNING_BUTTON.addEventListener("click", () => {
      this.setTuningModeActive(!this.isTuningMode);
    });
    this.TUNING_BUTTON.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      let values = Object.keys(this.tuningValueCache)
        .sort()
        .map((key) => key + " = " + this.tuningValueCache[key])
        .join("\n");
      window.sendMainMessage("ask-open-tuning-context-menu", {
        isTuningMode: this.isTuningMode,
        values: values,
        position: [event.clientX, event.clientY]
      });
    });

    // Periodic functions
    let periodic = () => {
      searchPeriodic();
      this.updateTitle();
      this.updateValues();
      this.updateTuningButton();
      window.requestAnimationFrame(periodic);
    };
    window.requestAnimationFrame(periodic);
    setInterval(() => {
      this.tuningModePublishCallbacks.forEach((callback) => callback());
    }, 250);
  }

  /** Returns the current state. */
  saveState(): SidebarState {
    return {
      width: this.sidebarWidth,
      expanded: [...this.expandedFields]
    };
  }

  /** Restores to the provided state. */
  restoreState(state: SidebarState) {
    let widthEqual = state.width === this.sidebarWidth;
    let expandedSet = new Set<string>(state.expanded);
    let expandedEqual = setsEqual(expandedSet, this.expandedFields);
    this.sidebarWidth = state.width;
    this.expandedFields = expandedSet;
    if (!widthEqual) this.updateWidth();
    if (!expandedEqual) this.refresh(true);
  }

  /** Toggles the visibility of the sidebar. */
  toggleVisible() {
    if (this.sidebarWidth === 0) {
      this.sidebarWidth = this.DEFAULT_SIDEBAR_WIDTH;
    } else {
      this.sidebarWidth *= -1;
    }
    this.updateWidth();
  }

  /** Updates the hovering effect on the search results. */
  private updateSearchHovered(scroll: boolean) {
    Array.from(this.SEARCH_RESULTS.children).forEach((element, index) => {
      if (index === this.searchHoveredIndex) {
        element.classList.add("hovered");
        if (scroll) {
          element.scrollIntoView({ block: "nearest" });
        }
      } else {
        element.classList.remove("hovered");
      }
    });
  }

  /** Updates the set of results based on the current query. */
  private updateSearchResults() {
    let query = this.SEARCH_INPUT.value;
    this.searchResults = query.length === 0 ? [] : searchFields(window.log, query);
    this.searchResults = this.searchResults.filter((field) => {
      if (isMetadataKey(field)) return false;
      let show = true;
      this.HIDDEN_KEYS.forEach((hiddenKey) => {
        if (field.startsWith("/" + hiddenKey)) show = false;
        if (field.startsWith("NT:/" + hiddenKey)) show = false;
        if (field.startsWith("NT:/AdvantageKit/" + hiddenKey)) show = false;
        if (field.startsWith("DS:/" + hiddenKey)) show = false;
        if (field.includes("/" + hiddenKey + "/")) show = false;
        if (field.endsWith("/" + hiddenKey)) show = false;
      });
      return show;
    });
    while (this.SEARCH_RESULTS.firstChild) {
      this.SEARCH_RESULTS.removeChild(this.SEARCH_RESULTS.firstChild);
    }
    this.searchResults.forEach((field, index) => {
      let div = document.createElement("div");
      this.SEARCH_RESULTS.appendChild(div);
      div.classList.add("search-results-item");
      div.innerText = field;
      div.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        this.searchHoveredIndex = index;
        this.runSearch();
      });
      div.addEventListener("mousemove", () => {
        this.searchHoveredIndex = index;
        this.updateSearchHovered(false);
      });
    });
  }

  /** Close the search and highlight the selected field. */
  private runSearch() {
    if (this.searchHoveredIndex === null || this.searchHoveredIndex >= this.searchResults.length) return;
    this.jumpToField(this.searchResults[this.searchHoveredIndex], false);
    this.SEARCH_INPUT.blur();
  }

  /** Expands, scrolls to, and highlights a field key or folder tree path in the sidebar. */
  jumpToField(key: string, isTreePath = false) {
    if (this.sidebarWidth <= 0) {
      this.toggleVisible();
    }
    if (this.pendingJumpTarget !== null) {
      clearTimeout(this.pendingJumpTarget.timeout);
      this.pendingJumpTarget = null;
    }

    this.searchKey = key;
    this.searchTargetIsPath = isTreePath;
    this.searchMatched = false;
    this.searchExpandCallbacks.forEach((callback) => callback());
    this.searchKey = null;
    this.searchTargetIsPath = false;

    // If the target is a not-yet-decoded generated subfield, expand its parent so it decodes
    if (!this.searchMatched && !isTreePath) {
      let existingKeys = window.log.getFieldKeys();
      let parentPrefix: string | null = null;
      existingKeys.forEach((candidate) => {
        if (key.startsWith(candidate + "/") && (parentPrefix === null || candidate.length > parentPrefix.length)) {
          parentPrefix = candidate;
        }
      });
      if (parentPrefix !== null) {
        this.pendingJumpTarget = {
          key: key,
          isTreePath: false,
          timeout: setTimeout(() => {
            this.pendingJumpTarget = null;
          }, 5000)
        };
        this.searchKey = parentPrefix;
        this.searchTargetIsPath = false;
        this.searchExpandCallbacks.forEach((callback) => callback());
        this.searchKey = null;
      }
    }
  }

  /** Selects a group of fields for multi-dragging. */
  selectFields(keys: string[]) {
    this.selectGroup = [...keys];
    this.selectGroupUpdateCallbacks.forEach((callback) => callback());
  }

  /** Updates the displayed width based on the current state. */
  private updateWidth() {
    let appliedWidth = Math.max(this.sidebarWidth, 0);
    document.documentElement.style.setProperty("--side-bar-width", appliedWidth.toString() + "px");
    document.documentElement.style.setProperty("--show-side-bar", appliedWidth === 0 ? "0" : "1");
  }

  /** Updates the title with the duration and field count. */
  private updateTitle() {
    let range = window.log.getTimestampRange();
    let liveTime = window.selection.getCurrentLiveTime();
    if (liveTime !== null) {
      range[1] = liveTime;
    }
    let title: string;
    if (this.fieldCount === 0) {
      title = t("hub.sidebar.titleDefault");
    } else {
      let runtime = range[1] - range[0];
      let key = "hub.sidebar.titleSeconds";
      if (runtime > 120) {
        runtime /= 60;
        key = "hub.sidebar.titleMinutes";
        if (runtime > 120) {
          runtime /= 60;
          key = "hub.sidebar.titleHours";
        }
      }
      let fieldsText = t("hub.sidebar.fields", { count: this.fieldCount });
      title = t(key, {
        fields: fieldsText,
        count: Math.floor(runtime),
        duration: formatNumberAuto(Math.floor(runtime))
      });
    }
    if (title !== this.SIDEBAR_TITLE.innerText) {
      this.SIDEBAR_TITLE.innerText = title;
    }
  }

  /** Updates the values displayed next to next field. */
  private updateValues() {
    let time: number | null = null;
    let selectionMode = window.selection.getMode();
    let hoveredTime = window.selection.getHoveredTime();
    let selectedTime = window.selection.getSelectedTime();
    if (selectionMode === SelectionMode.Playback || selectionMode === SelectionMode.Locked) {
      time = selectedTime as number;
    } else if (hoveredTime !== null) {
      time = hoveredTime;
    } else if (selectedTime !== null) {
      time = selectedTime;
    }
    this.updateValueCallbacks.forEach((callback) => callback(time));
  }

  /** Show or hide tuning button based on tuner availability. */
  private updateTuningButton() {
    let tuningButtonVisible = !this.TUNING_BUTTON.hidden;
    let tunerAvailable = window.tuner !== null && window.tuner.hasTunableFields();
    if (tuningButtonVisible !== tunerAvailable) {
      this.TUNING_BUTTON.hidden = !tunerAvailable;
      document.documentElement.style.setProperty("--show-tuning-button", tunerAvailable ? "1" : "0");
      if (!tunerAvailable) {
        this.setTuningModeActive(false);
      }
    }
  }

  private setTuningModeActive(active: boolean) {
    this.isTuningMode = active;
    this.setTuningModeActiveCallbacks.forEach((callback) => {
      callback(active);
    });
    if (active) {
      this.TUNING_BUTTON.classList.add("active");
    } else {
      this.TUNING_BUTTON.classList.remove("active");
    }
  }

  /** Refresh based on new log data or expanded field list. */
  refresh(forceRefresh: boolean = false) {
    let fieldKeys = window.log.getFieldKeys();
    let fieldsChanged = forceRefresh || !arraysEqual(fieldKeys, this.lastFieldKeys);
    this.lastFieldKeys = fieldKeys;

    if (fieldsChanged) {
      // Update field count
      this.fieldCount = window.log.getFieldCount();

      // Remove old list
      let originalScroll = this.SIDEBAR.scrollTop;
      while (this.FIELD_LIST.firstChild) {
        this.FIELD_LIST.removeChild(this.FIELD_LIST.firstChild);
      }
      this.activeFields = new Set();
      this.activeFieldCallbacks = [];
      this.updateTypeWarningCallbacks = [];
      this.updateValueCallbacks = [];
      this.selectGroupUpdateCallbacks = [];
      this.searchExpandCallbacks = [];
      this.setTuningModeActiveCallbacks = [];
      this.tuningModePublishCallbacks = [];
      this.updateMetadataCallbacks = [];
      this.updateLoadingCallbacks = [];

      // Add new list
      let tree = window.log.getFieldTree();
      let treeRootPrefix = "";
      let rootKeys = Object.keys(tree).filter((x) => !x.startsWith("."));
      if (rootKeys.length === 1 && tree[rootKeys[0]].fullKey === null) {
        // If only one table, use it as the root
        treeRootPrefix += "/" + rootKeys[0];
        tree = tree[rootKeys[0]].children;
      }
      // Repeat to use "DS:/Dscomm/" as the root if available
      let secondaryRootKeys = Object.keys(tree).filter((x) => !x.startsWith("."));
      if (
        secondaryRootKeys.length === 1 &&
        secondaryRootKeys[0] === "Dscomm" &&
        tree[secondaryRootKeys[0]].fullKey === null
      ) {
        treeRootPrefix += "/" + secondaryRootKeys[0];
        tree = tree[secondaryRootKeys[0]].children;
      }
      this.currentTree = tree;
      this.treeRootPrefix = treeRootPrefix;
      Object.keys(tree)
        .filter((key) => !this.isHiddenTreePath(key, "/" + key))
        .sort((a, b) => this.sortKeys(a, b, true))
        .forEach((key) => {
          this.addFields(key, "/" + key, tree[key], this.FIELD_LIST, 0);
        });
      this.SIDEBAR.scrollTop = originalScroll;

      // Retry pending jump if a generated subfield just finished decoding
      if (this.pendingJumpTarget !== null && fieldKeys.includes(this.pendingJumpTarget.key)) {
        let pending = this.pendingJumpTarget;
        this.jumpToField(pending.key, pending.isTreePath);
      }

      // Update search
      this.updateSearchResults();
    } else {
      // Update type warnings and metadata
      this.updateTypeWarningCallbacks.forEach((callback) => callback());
      this.updateMetadataCallbacks.forEach((callback) => callback());
      this.updateLoadingCallbacks.forEach((callback) => callback(window.getLoadingFields()));
    }
  }

  /** Checks whether a node in the sidebar tree should be hidden. */
  private isHiddenTreePath(key: string, fullTitle: string): boolean {
    return this.HIDDEN_KEYS.includes(key) || isMetadataTreePath(this.treeRootPrefix + fullTitle);
  }

  /** Recursively adds a set of fields. */
  private addFields(
    title: string,
    fullTitle: string,
    field: LogFieldTree,
    parentElement: HTMLElement,
    indent: number,
    generated = false
  ) {
    let hasChildren = Object.keys(field.children).length > 0;
    let childrenGenerated = generated || (field.fullKey !== null && window.log.isGeneratedParent(field.fullKey));

    // Create element
    let fieldElementContainer = document.createElement("div");
    parentElement.appendChild(fieldElementContainer);
    fieldElementContainer.classList.add("field-item-container");
    let fieldElement = document.createElement("div");
    fieldElementContainer.appendChild(fieldElement);
    fieldElement.classList.add("field-item");
    if (generated) {
      fieldElement.classList.add("generated");
    }
    let valueElement = document.createElement("div");
    fieldElementContainer.appendChild(valueElement);
    valueElement.classList.add("field-value");
    fieldElementContainer.style.setProperty("--value-width", "0px");

    // Active fields callback
    this.activeFieldCallbacks.push(() => {
      let rect = fieldElement.getBoundingClientRect();
      let expanded = rect.height > 0;
      let onScreen = rect.height > 0 && rect.width > 0 && rect.top >= -rect.height && rect.top <= window.innerHeight;

      if (field.fullKey !== null) {
        let isActive = false;
        let type = window.log.getType(field.fullKey);
        let structuredType = window.log.getStructuredType(field.fullKey);
        let wpilibType = window.log.getWpilibType(field.fullKey);

        // Active if expanded and array or structured
        if (
          expanded &&
          (type === LoggableType.BooleanArray ||
            type === LoggableType.NumberArray ||
            type === LoggableType.StringArray ||
            (type !== LoggableType.Empty && structuredType !== null) ||
            (type === LoggableType.Raw && wpilibType !== null && CustomSchemas.has(wpilibType)))
        ) {
          isActive = true;
        }

        // Active if number, boolean, or string and on screen
        if (
          onScreen &&
          (type === LoggableType.Number || type === LoggableType.Boolean || type === LoggableType.String)
        ) {
          isActive = true;
        }

        // Apply active status
        if (isActive) {
          this.activeFields.add(field.fullKey);
        } else {
          this.activeFields.delete(field.fullKey);
        }
      }

      // Add type subkey if available
      if (TYPE_KEY in field.children && field.children[TYPE_KEY].fullKey !== null) {
        let typeKey = field.children[TYPE_KEY].fullKey;
        if (expanded) {
          this.activeFields.add(typeKey);
        } else {
          this.activeFields.delete(typeKey);
        }
      }
    });

    // Add icons
    let closedIcon = this.ICON_TEMPLATES.children[0].cloneNode(true) as HTMLElement;
    let openIcon = this.ICON_TEMPLATES.children[1].cloneNode(true) as HTMLElement;
    let neutralIcon = this.ICON_TEMPLATES.children[2].cloneNode(true) as HTMLElement;
    fieldElement.append(closedIcon, openIcon, neutralIcon);
    closedIcon.style.display = hasChildren ? "initial" : "none";
    openIcon.style.display = "none";
    neutralIcon.style.display = hasChildren ? "none" : "initial";

    // Create label
    let label = document.createElement("div");
    fieldElement.appendChild(label);
    label.classList.add("field-item-label");
    if (
      (indent === 0 ||
        (indent === this.INDENT_SIZE_PX &&
          (fullTitle.startsWith("/AdvantageKit") || fullTitle.startsWith("/" + this.MERGED_KEY)))) &&
      (this.KNOWN_KEYS.includes(title) || title.startsWith(this.MERGED_KEY))
    ) {
      label.classList.add("known");
    }
    {
      let labelSpan = document.createElement("span");
      label.appendChild(labelSpan);
      labelSpan.innerText = title;
    }
    if (field.fullKey !== null) {
      label.classList.add("full-key");
    }
    if (field.fullKey) {
      {
        let typeWarningSpan = document.createElement("span");
        label.appendChild(typeWarningSpan);
        typeWarningSpan.innerHTML = " &#x26A0;";
        typeWarningSpan.style.cursor = "help";
        const warningText = t("hub.sidebar.conflictMessage");
        typeWarningSpan.addEventListener("click", () => {
          window.sendMainMessage("alert", {
            title: t("hub.sidebar.conflictTitle"),
            content: warningText
          });
        });
        typeWarningSpan.title = warningText;
        let lastHidden = false;
        let updateTypeWarning = () => {
          let hidden = !window.log.getTypeWarning(field.fullKey!);
          if (hidden !== lastHidden) {
            lastHidden = hidden;
            typeWarningSpan.hidden = hidden;
          }
        };
        this.updateTypeWarningCallbacks.push(updateTypeWarning);
        updateTypeWarning();
      }
      let structuredType = window.log.getStructuredType(field.fullKey);
      if (structuredType !== null) {
        let typeLabel = document.createElement("span");
        typeLabel.classList.add("field-item-type-label");
        label.appendChild(typeLabel);
        if (document.documentElement.dir === "rtl") {
          typeLabel.innerHTML = htmlEncode(structuredType) + " &ndash; ";
        } else {
          typeLabel.innerHTML = " &ndash; " + htmlEncode(structuredType);
        }
      }
    } else {
      if (title.startsWith(this.MERGED_KEY) && indent === 0) {
        let mergeIndex = Number(title.slice(this.MERGED_KEY.length));
        let mergedFilenames = this.getFilenames();
        if (mergeIndex < mergedFilenames.length) {
          let filename = mergedFilenames[mergeIndex];

          let typeLabel = document.createElement("span");
          typeLabel.classList.add("field-item-type-label");
          label.appendChild(typeLabel);
          if (document.documentElement.dir === "rtl") {
            typeLabel.innerHTML = htmlEncode(filename) + " &ndash; ";
          } else {
            typeLabel.innerHTML = " &ndash; " + htmlEncode(filename);
          }
        }
      }
    }

    // Right-click context menu for copying field paths and exporting child logs
    let mouseDownInfo: [number, number, number, number] | null = null;
    label.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      mouseDownInfo = null;
      let childLogExtension: string | null = null;
      let logFilename: string | null = null;
      if (field.fullKey !== null && window.log.getType(field.fullKey) === LoggableType.Raw) {
        let wpilibType = window.log.getWpilibType(field.fullKey);
        let structuredType = window.log.getStructuredType(field.fullKey);
        if (isChildLog(wpilibType, structuredType)) {
          childLogExtension = getChildLogExtension(wpilibType, structuredType);
          if (childLogExtension !== null) {
            let mergeIndex = 0;
            if (fullTitle.startsWith("/" + this.MERGED_KEY)) {
              let nextSlash = fullTitle.indexOf("/", 1);
              let rootSegment = nextSlash === -1 ? fullTitle.slice(1) : fullTitle.slice(1, nextSlash);
              let parsedIndex = Number(rootSegment.slice(this.MERGED_KEY.length));
              if (!Number.isNaN(parsedIndex)) {
                mergeIndex = parsedIndex;
              }
            }
            let filenames = this.getFilenames();
            if (mergeIndex < filenames.length) {
              logFilename = filenames[mergeIndex];
            }
          }
        }
      }
      let relatedKeys =
        field.fullKey !== null
          ? getRelatedFieldKeys(window.log, field.fullKey)
          : getRelatedTreePaths(this.currentTree, fullTitle, (name, path) => this.isHiddenTreePath(name, path));
      window.sendMainMessage("ask-open-sidebar-context-menu", {
        title: title,
        fullTitle: fullTitle,
        fullKey: field.fullKey,
        relatedKeys: relatedKeys,
        relatedIsTreePath: field.fullKey === null,
        childLogKey: childLogExtension !== null ? field.fullKey : null,
        childLogExtension: childLogExtension,
        logFilename: logFilename,
        position: [event.clientX, event.clientY]
      });
    });

    // Search / jump highlight callback (applies to both fields and folders)
    let highlightForSearch = () => {
      if (
        this.searchKey !== null &&
        (this.searchTargetIsPath ? fullTitle === this.searchKey : field.fullKey === this.searchKey)
      ) {
        this.searchMatched = true;
        // @ts-expect-error
        fieldElement.scrollIntoViewIfNeeded(); // Available in Chromium but not standard
        fieldElementContainer.classList.add("highlight");
        setTimeout(() => fieldElementContainer.classList.remove("highlight"), 3000);
      }
    };
    this.searchExpandCallbacks.push(highlightForSearch);
    highlightForSearch(); // Try immediately in case this field was generating while expanding for search

    // Full key fields
    if (field.fullKey !== null) {
      // Dragging support
      {
        let dragEvent = (x: number, y: number, offsetX: number, offsetY: number) => {
          let isGroup = this.selectGroup.includes(field.fullKey !== null ? field.fullKey : "");
          while (this.DRAG_ITEM.firstChild) {
            this.DRAG_ITEM.removeChild(this.DRAG_ITEM.firstChild);
          }

          let text = document.createElement("span");
          text.classList.add("field-text");
          this.DRAG_ITEM.appendChild(text);
          text.innerText = title + (isGroup ? "\u2026" : "");
          text.style.fontWeight = isGroup ? "bolder" : "initial";

          window.startDrag(x, y, offsetX, offsetY, {
            fields: isGroup ? this.selectGroup : [field.fullKey],
            children: isGroup
              ? []
              : Object.values(field.children)
                  .map((x) => x.fullKey)
                  .filter((x) => x !== null && !x.endsWith("/length"))
          });
          if (isGroup) {
            this.selectGroup = [];
            this.selectGroupUpdateCallbacks.forEach((callback) => callback());
          }
        };
        label.addEventListener("mousedown", (event) => {
          mouseDownInfo = [event.clientX, event.clientY, event.offsetX, event.offsetY];
        });
        window.addEventListener("mousemove", (event) => {
          if (mouseDownInfo !== null) {
            if (
              Math.abs(event.clientX - mouseDownInfo[0]) >= this.FIELD_DRAG_THRESHOLD_PX ||
              Math.abs(event.clientY - mouseDownInfo[1]) >= this.FIELD_DRAG_THRESHOLD_PX
            ) {
              dragEvent(mouseDownInfo[0], mouseDownInfo[1], mouseDownInfo[2], mouseDownInfo[3]);
              mouseDownInfo = null;
            }
          }
        });
        label.addEventListener("mouseup", (event) => {
          if (mouseDownInfo !== null) {
            if (
              (event.ctrlKey || event.metaKey) &&
              Math.abs(event.clientX - mouseDownInfo[0]) < this.FIELD_DRAG_THRESHOLD_PX &&
              Math.abs(event.clientY - mouseDownInfo[1]) < this.FIELD_DRAG_THRESHOLD_PX
            ) {
              let index = this.selectGroup.indexOf(field.fullKey !== null ? field.fullKey : "");
              if (index === -1) {
                this.selectGroup.push(field.fullKey !== null ? field.fullKey : "");
                label.style.fontWeight = "bolder";
              } else {
                this.selectGroup.splice(index, 1);
                label.style.fontWeight = "initial";
              }
            }
            mouseDownInfo = null;
          }
        });
        let touchDragTimer: ReturnType<typeof setTimeout> | null = null;
        let touchStartPos: [number, number] | null = null;
        const cancelTouchDragTimer = () => {
          if (touchDragTimer !== null) {
            clearTimeout(touchDragTimer);
            touchDragTimer = null;
          }
          touchStartPos = null;
          if (this.cancelActiveTouchDrag === cancelTouchDragTimer) {
            this.cancelActiveTouchDrag = null;
          }
        };
        label.addEventListener(
          "touchstart",
          (event) => {
            cancelTouchDragTimer();
            if (event.targetTouches.length !== 1) {
              return;
            }
            let touch = event.targetTouches[0];
            let rect = label.getBoundingClientRect();
            let startX = touch.clientX;
            let startY = touch.clientY;
            let offsetX = startX - rect.x;
            let offsetY = startY - rect.y;
            let startScrollTop = this.SIDEBAR.scrollTop;
            let startScrollLeft = this.SIDEBAR.scrollLeft;
            touchStartPos = [startX, startY];
            this.cancelActiveTouchDrag = cancelTouchDragTimer;
            touchDragTimer = setTimeout(() => {
              touchDragTimer = null;
              touchStartPos = null;
              if (this.cancelActiveTouchDrag === cancelTouchDragTimer) {
                this.cancelActiveTouchDrag = null;
              }
              if (this.SIDEBAR.scrollTop !== startScrollTop || this.SIDEBAR.scrollLeft !== startScrollLeft) {
                return;
              }
              this.SIDEBAR.style.overflow = "hidden";
              dragEvent(startX, startY, offsetX, offsetY);
            }, 250);
          },
          { passive: true }
        );
        label.addEventListener(
          "touchmove",
          (event) => {
            if (touchStartPos === null || event.targetTouches.length !== 1) return;
            let touch = event.targetTouches[0];
            if (Math.abs(touch.clientX - touchStartPos[0]) > 8 || Math.abs(touch.clientY - touchStartPos[1]) > 8) {
              cancelTouchDragTimer();
            }
          },
          { passive: true }
        );
        label.addEventListener("touchend", cancelTouchDragTimer, { passive: true });
        label.addEventListener("touchcancel", cancelTouchDragTimer, { passive: true });
      }

      // Select update callback
      let updateSelectStyle = () => {
        label.style.fontWeight = this.selectGroup.includes(field.fullKey!) ? "bolder" : "initial";
      };
      this.selectGroupUpdateCallbacks.push(updateSelectStyle);
      updateSelectStyle();

      // Update value callback
      let type = window.log.getType(field.fullKey);
      let numValueInput: HTMLInputElement | null = null;
      let numValueSpan: HTMLElement | null = null;
      if (type === LoggableType.Boolean) {
        let svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        valueElement.appendChild(svg);
        svg.setAttributeNS(null, "width", "9");
        svg.setAttributeNS(null, "height", "9");
        let circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        svg.appendChild(circle);
        circle.setAttributeNS(null, "cx", "4.5");
        circle.setAttributeNS(null, "cy", "4.5");
        circle.setAttributeNS(null, "r", "4.5");
        let line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        svg.appendChild(line);
        line.setAttributeNS(null, "x1", "0");
        line.setAttributeNS(null, "y1", "0");
        line.setAttributeNS(null, "x2", "9");
        line.setAttributeNS(null, "y2", "9");
        line.setAttributeNS(null, "stroke-width", "2");
        line.setAttributeNS(null, "stroke", "white");
        line.setAttributeNS(null, "clip-path", "url(#booleanCircleClip)");

        // Update values periodically
        let firstUpdate = true;
        let lastValue: boolean | null = null;
        let lastHidden: boolean | null = null;
        this.updateValueCallbacks.push((time) => {
          let rect = fieldElement.getBoundingClientRect();
          let onScreen =
            rect.height > 0 && rect.width > 0 && rect.top >= -rect.height && rect.top <= window.innerHeight;
          if (!onScreen) return;

          let value: boolean | null =
            time === null ? null : getOrDefault(window.log, field.fullKey!, LoggableType.Boolean, time, null);
          if (!firstUpdate && value === lastValue) return;
          firstUpdate = false;
          lastValue = value;

          if (value !== null) {
            const darkMode = isDarkTheme();
            circle.setAttributeNS(null, "fill", value ? (darkMode ? "lightgreen" : "green") : "red");
            line.style.display = value ? "none" : "initial";
          }
          let hidden = value === null;
          valueElement.hidden = hidden;
          if (hidden !== lastHidden) {
            lastHidden = hidden;
            let valueWidth = valueElement.clientWidth === 0 ? 0 : valueElement.clientWidth + this.VALUE_WIDTH_MARGIN_PX;
            fieldElementContainer.style.setProperty("--value-width", valueWidth.toString() + "px");
          }
        });

        // Tuning mode controls
        svg.addEventListener("click", () => {
          if (!svg.classList.contains("tunable")) return;
          let oldValue = circle.getAttributeNS(null, "fill") !== "red";
          let value = !oldValue;
          let liveTime = window.selection.getCurrentLiveTime();
          if (liveTime !== null) {
            this.tuningValueCache[field.fullKey!] = value.toString();
            window.tuner?.publish(field.fullKey!, value);
            window.log.putBoolean(field.fullKey!, liveTime, value);
          }
        });
        let setTuningModeActive = (active: boolean) => {
          active = active && window.tuner !== null && window.tuner.isTunable(field.fullKey!);
          if (active) {
            svg.classList.add("tunable");
          } else {
            svg.classList.remove("tunable");
            delete this.tuningValueCache[field.fullKey!];
          }
        };
        this.setTuningModeActiveCallbacks.push(setTuningModeActive);
        setTuningModeActive(this.isTuningMode);
      } else if (type === LoggableType.Number) {
        // Create wrapper elements
        numValueInput = document.createElement("input");
        numValueInput.hidden = true;
        numValueInput.type = "number";
        numValueInput.title = t("hub.sidebar.setValueTitle");
        valueElement.appendChild(numValueInput);
        numValueSpan = document.createElement("span");
        valueElement.appendChild(numValueSpan);

        // Add callback
        let firstUpdate = true;
        let lastValue: number | null = null;
        let lastCharCount: number | null = null;
        this.updateValueCallbacks.push((time) => {
          let rect = fieldElement.getBoundingClientRect();
          let onScreen =
            rect.height > 0 && rect.width > 0 && rect.top >= -rect.height && rect.top <= window.innerHeight;
          if (!onScreen) return;

          let value: number | null =
            time === null ? null : getOrDefault(window.log, field.fullKey!, LoggableType.Number, time, null);
          if (!firstUpdate && value === lastValue) return;
          firstUpdate = false;
          lastValue = value;

          let valueStr = value !== null ? formatNumberAuto(value) : "";
          numValueInput!.placeholder = valueStr;
          numValueSpan!.innerText = valueStr;
          let charCount = valueStr.length;
          if (charCount !== lastCharCount) {
            lastCharCount = charCount;
            let valueWidth = valueElement.clientWidth === 0 ? 0 : valueElement.clientWidth + this.VALUE_WIDTH_MARGIN_PX;
            fieldElementContainer.style.setProperty("--value-width", valueWidth.toString() + "px");
          }
        });
      } else if (type === LoggableType.String) {
        let firstUpdate = true;
        let lastValue: string | null = null;
        let lastCharCount: number | null = null;
        let lastSidebarWidth = 0;
        this.updateValueCallbacks.push((time) => {
          let rect = fieldElement.getBoundingClientRect();
          let onScreen =
            rect.height > 0 && rect.width > 0 && rect.top >= -rect.height && rect.top <= window.innerHeight;
          if (!onScreen) return;

          let value: string | null =
            time === null ? null : getOrDefault(window.log, field.fullKey!, LoggableType.String, time, null);
          if (!firstUpdate && value === lastValue && this.sidebarWidth === lastSidebarWidth) return;
          firstUpdate = false;
          lastValue = value;
          lastSidebarWidth = this.sidebarWidth;

          let valueStr = "";
          if (value !== null) {
            const maxCharacters = Math.round(this.sidebarWidth * 0.03);
            if (value.length > maxCharacters) {
              valueStr = value.substring(0, maxCharacters - 1) + "\u2026";
            } else {
              valueStr = value;
            }
          } else {
            valueStr = "";
          }
          valueElement.innerText = valueStr;
          let charCount = valueStr.length;
          if (charCount !== lastCharCount) {
            lastCharCount = charCount;
            let valueWidth = valueElement.clientWidth === 0 ? 0 : valueElement.clientWidth + this.VALUE_WIDTH_MARGIN_PX;
            fieldElementContainer.style.setProperty("--value-width", valueWidth.toString() + "px");
          }
        });
      }

      // Tuning mode callbacks for number
      if (type === LoggableType.Number) {
        // Enable & disable tuning mode
        let setTuningModeActive = (active: boolean) => {
          active = active && window.tuner !== null && window.tuner.isTunable(field.fullKey!);
          numValueInput!.hidden = !active;
          numValueSpan!.hidden = active;
          if (!active) {
            delete this.tuningValueCache[field.fullKey!];
          }
          let valueWidth = valueElement.clientWidth === 0 ? 0 : valueElement.clientWidth + this.VALUE_WIDTH_MARGIN_PX;
          fieldElementContainer.style.setProperty("--value-width", valueWidth.toString() + "px");
        };
        this.setTuningModeActiveCallbacks.push(setTuningModeActive);
        setTuningModeActive(this.isTuningMode);

        // Manage focus
        let isFocused = false;
        numValueInput?.addEventListener("focus", () => (isFocused = true));
        numValueInput?.addEventListener("blur", () => (isFocused = false));
        numValueInput?.addEventListener("keydown", (event) => {
          if (event.key === "Enter") numValueInput?.blur();
        });

        // Publish & unpublish value
        let lastHasValue = false;
        this.tuningModePublishCallbacks.push(() => {
          if (!this.isTuningMode || isFocused) return;
          let value = Number(numValueInput!.value);
          let hasValue = numValueInput!.value.length > 0 && !isNaN(value) && isFinite(value);
          if (hasValue) {
            this.tuningValueCache[field.fullKey!] = numValueInput!.value;
            let liveTime = window.selection.getCurrentLiveTime();
            if (liveTime !== null) {
              window.tuner?.publish(field.fullKey!, value);
              window.log.putNumber(field.fullKey!, liveTime, value);
            }
          } else if (lastHasValue) {
            delete this.tuningValueCache[field.fullKey!];
            window.tuner?.unpublish(field.fullKey!);
          }
          lastHasValue = hasValue;
        });

        // Set initial value from cache
        if (field.fullKey in this.tuningValueCache) {
          numValueInput!.value = this.tuningValueCache[field.fullKey];
        }
      }

      // Metadata callback
      let lastMetadata: string | null = null;
      let updateMetadata = () => {
        let metadata = window.log.getMetadataString(field.fullKey!);
        if (metadata === lastMetadata) return;
        lastMetadata = metadata;
        label.title = formatMetadataString(metadata);
      };
      this.updateMetadataCallbacks.push(updateMetadata);
      updateMetadata();

      // Loading callback
      let lastLoading = false;
      let updateLoading = (loadingFields: Set<string>) => {
        let isLoading = loadingFields.has(field.fullKey!);
        if (isLoading && !lastLoading) {
          label.classList.add("loading");
        } else if (!isLoading && lastLoading) {
          label.classList.remove("loading");
        }
        lastLoading = isLoading;
      };
      this.updateLoadingCallbacks.push(updateLoading);
      updateLoading(window.getLoadingFields());
    }

    // Add children
    if (hasChildren) {
      let childSpan = document.createElement("span");
      parentElement.appendChild(childSpan);
      childSpan.style.setProperty("--indent", (indent + this.INDENT_SIZE_PX).toString() + "px");
      childSpan.hidden = true;

      let firstExpand = true;
      let currentlyExpanded = false;
      let setExpanded = (expanded: boolean) => {
        currentlyExpanded = expanded;

        // Update icon and span display
        childSpan.hidden = !expanded;
        closedIcon.style.display = expanded ? "none" : "initial";
        openIcon.style.display = expanded ? "initial" : "none";
        if (expanded) {
          this.expandedFields.add(fullTitle);
        } else {
          this.expandedFields.delete(fullTitle);
        }

        // Add children if first time
        if (firstExpand) {
          firstExpand = false;
          let childKeys = Object.keys(field.children).filter(
            (key) => !this.isHiddenTreePath(key, fullTitle + "/" + key)
          );
          if (fullTitle === "/AdvantageKit" || fullTitle === "/NT" || fullTitle.startsWith("/" + this.MERGED_KEY)) {
            // Apply known keys sorting
            childKeys = childKeys.sort((a, b) => this.sortKeys(a, b, true));
          } else {
            childKeys = childKeys.sort((a, b) => this.sortKeys(a, b));
          }
          childKeys.forEach((key) => {
            this.addFields(
              key,
              fullTitle + "/" + key,
              field.children[key],
              childSpan,
              indent + this.INDENT_SIZE_PX,
              childrenGenerated
            );
          });
        }
      };

      // Search expand callback
      let expandForSearch = () => {
        if (this.searchKey === null) return;
        let shouldExpand = false;
        if (this.searchTargetIsPath) {
          shouldExpand = this.searchKey.startsWith(fullTitle + "/");
        } else {
          if (field.fullKey === this.searchKey && this.pendingJumpTarget !== null) {
            shouldExpand = true;
          } else {
            let searchTree = (tree: LogFieldTree) => {
              if (tree.fullKey === this.searchKey) {
                shouldExpand = true;
              } else {
                Object.values(tree.children).forEach((tree) => searchTree(tree));
              }
            };
            Object.values(field.children).forEach((tree) => searchTree(tree));
          }
        }
        if (shouldExpand && !currentlyExpanded) {
          setExpanded(true);
        }
      };
      this.searchExpandCallbacks.push(expandForSearch);
      expandForSearch(); // Try immediately in case this field was generating while expanding for search

      // User controls
      closedIcon.addEventListener("click", () => setExpanded(true));
      openIcon.addEventListener("click", () => setExpanded(false));
      if (this.expandedFields.has(fullTitle)) setExpanded(true);
    }
  }

  /** Soring function that uses the known keys (optionally) and correctly interprets numbers within strings. */
  private sortKeys(a: string, b: string, useKnown: boolean = false): number {
    // Check for known keys
    if (useKnown) {
      let isMerged = (key: string) => key.startsWith(this.MERGED_KEY);
      if (isMerged(a) && !isMerged(b)) return 1;
      if (!isMerged(a) && isMerged(b)) return -1;

      let isKnown = (key: string) => this.KNOWN_KEYS.includes(key);
      if (isKnown(a) && !isKnown(b)) return 1;
      if (!isKnown(a) && isKnown(b)) return -1;
    }
    return a.localeCompare(b, undefined, { numeric: true });
  }

  /** Returns the set of field keys that are currently visible. */
  getActiveFields(): Set<string> {
    if (this.sidebarWidth > 0) {
      this.activeFieldCallbacks.forEach((callback) => callback());
      return this.activeFields;
    } else {
      return new Set();
    }
  }
}

// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { TFunction } from "i18next";
import { AdvantageScopeAssets } from "../shared/AdvantageScopeAssets";
import { HubState } from "../shared/HubState";
import NamedMessage from "../shared/NamedMessage";
import Preferences, { getRobotAddress } from "../shared/Preferences";
import Selection from "../shared/Selection";
import { SourceListItemState, SourceListTypeMemory } from "../shared/SourceListConfig";
import { Distribution, DISTRIBUTION, IS_LITE } from "../shared/buildConstants";
import Log from "../shared/log/Log";
import { MERGE_PREFIX } from "../shared/log/LogKeyUtils";
import { getEnabledData } from "../shared/log/RobotState";
import { calcMockProgress, clampValue, htmlEncode, scaleValue } from "../shared/util";
import SelectionImpl from "./SelectionImpl";
import Sidebar from "./Sidebar";
import SourceList from "./SourceList";
import Tabs from "./Tabs";
import WorkerManager from "./WorkerManager";
import ConsoleController from "./controllers/ConsoleController";
import { HistoricalDataSource, HistoricalDataSourceStatus } from "./dataSources/HistoricalDataSource";
import { LiveDataSource, LiveDataSourceStatus } from "./dataSources/LiveDataSource";
import LiveDataTuner from "./dataSources/LiveDataTuner";
import PhoenixDiagnosticsSource from "./dataSources/PhoenixDiagnosticsSource";
import FTCDashboardSource from "./dataSources/ftcdashboard/FTCDashboardSource";
import { NT4Publisher, NT4PublisherStatus } from "./dataSources/nt4/NT4Publisher";
import NT4Source, { NT4Mode } from "./dataSources/nt4/NT4Source";
import RLOGServerSource from "./dataSources/rlog/RLOGServerSource";

// Constants
const STATE_SAVE_PERIOD_MS = 250;
const TYPE_MEMORY_SAVE_PERIOD_MS = 1000;
const DRAG_ITEM = document.getElementById("dragItem") as HTMLElement;
const UPDATE_BUTTON = document.getElementsByClassName("update")[0] as HTMLElement;
const FEEDBACK_BUTTON = document.getElementsByClassName("feedback")[0] as HTMLElement;

// Global variables
declare global {
  interface Window {
    t: TFunction;
    lang: string;

    log: Log;
    preferences: Preferences | null;
    assets: AdvantageScopeAssets | null;
    typeMemory: SourceListTypeMemory;
    platform: string;
    platformRelease: string;
    platformArch: string;
    appVersion: string;
    isFullscreen: boolean;
    isFocused: boolean;
    isBattery: boolean;
    fps: boolean;

    selection: Selection;
    sidebar: Sidebar;
    tabs: Tabs;
    tuner: LiveDataTuner | null;
    getLoadingFields(): Set<string>;

    messagePort: MessagePort | null;
    sendMainMessage: (name: string, data?: any) => void;
    startDrag: (x: number, y: number, offsetX: number, offsetY: number, data: any) => void;

    // Provided by preload script
    electron: {
      getFilePath(file: File): string;
    };
  }
}

window.log = new Log();
window.preferences = null;
window.assets = null;
window.typeMemory = {};
window.platform = "";
window.platformRelease = "";
window.isFullscreen = false;
window.isFocused = true;
window.isBattery = false;
window.fps = false;

window.selection = new SelectionImpl();
window.sidebar = new Sidebar(() =>
  historicalSources.map((entry) => {
    let components = entry.path.split(window.platform === "win32" ? "\\" : "/");
    return components[components.length - 1];
  })
);
window.tabs = new Tabs();
window.tuner = null;
window.messagePort = null;

let historicalSources: {
  source: HistoricalDataSource;
  path: string;
  progress: number | null;
  progressIncluded: boolean;
}[] = [];
let liveSource: LiveDataSource | null = null;
let publisher: NT4Publisher | null = null;
let isExporting = false;
let logFriendlyName: string | null = null;
let liveActive = false;
let liveConnected = false;

let dragActive = false;
let dragOffsetX = 0;
let dragOffsetY = 0;
let dragLastX = 0;
let dragLastY = 0;
let dragData: any = null;

// WINDOW UTILITIES

function setWindowTitle(name: string, status?: string) {
  let appTitle =
    DISTRIBUTION === Distribution.LiteDS ? t("hub.titleLiteDs") : IS_LITE ? t("hub.titleLite") : t("hub.title");
  let isolatedName = "\u2066" + htmlEncode(name) + "\u2069";
  let title = status
    ? t("hub.titleWithStatus", {
        name: isolatedName,
        status: htmlEncode(status),
        app: htmlEncode(appTitle)
      })
    : t("hub.titleWithName", {
        name: isolatedName,
        app: htmlEncode(appTitle)
      });
  document.getElementsByTagName("title")[0].innerHTML = title;
  document.getElementsByClassName("title-bar-text")[0].innerHTML = title;
}

/** Shows or hides the loading indicator and updates progress. Pass "null" to disable loading indicator. */
function setLoading(progress: number | null) {
  let showLoadingGlowProperty = progress !== null ? "1" : "0";
  if (document.documentElement.style.getPropertyValue("--show-loading-glow") !== showLoadingGlowProperty) {
    document.documentElement.style.setProperty("--show-loading-glow", showLoadingGlowProperty);
  }
  if (progress !== null) {
    document.documentElement.style.setProperty("--loading-glow-progress", progress.toString());
  }
}

function updateFancyWindow() {
  // Using fancy title bar?
  let releaseSplit = window.platformRelease.split(".");
  if (window.platform === "darwin" && !window.isFullscreen) {
    document.body.classList.add("fancy-title-bar-mac");
  } else {
    document.body.classList.remove("fancy-title-bar-mac");
  }
  if (window.platform === "win32") {
    document.body.classList.add("fancy-title-bar-win");
  } else {
    document.body.classList.remove("fancy-title-bar-win");
  }
  if (window.platform === "linux") {
    document.body.classList.add("fancy-title-bar-linux");
  } else {
    document.body.classList.remove("fancy-title-bar-linux");
  }
  if (window.platform === "lite") {
    document.body.classList.add("fancy-title-bar-lite");
  } else {
    document.body.classList.remove("fancy-title-bar-lite");
  }

  // Using fancy sidebar?
  if (window.platform === "darwin") {
    document.body.classList.add("fancy-side-bar-mac");

    // macOS Golden Gate switched to a different sidebar style
    if (Number(releaseSplit[0]) >= 27) {
      document.body.classList.add("fancy-side-bar-mac-27");
    } else {
      document.body.classList.remove("fancy-side-bar-mac-27");
    }
  } else {
    document.body.classList.remove("fancy-side-bar-mac");
  }
  if (window.platform === "win32" && Number(releaseSplit[releaseSplit.length - 1]) >= 22621) {
    // Windows 11 22H2
    document.body.classList.add("fancy-side-bar-win");
  } else {
    document.body.classList.remove("fancy-side-bar-win");
  }
}

function setExporting(exporting: boolean) {
  if (exporting !== isExporting) {
    isExporting = exporting;
    window.sendMainMessage("set-exporting", exporting);
  }
}

// MANAGE STATE

/** Returns the current state. */
function saveState(): HubState {
  return {
    sidebar: window.sidebar.saveState(),
    tabs: window.tabs.saveState()
  };
}

/** Restores to the provided state. */
function restoreState(state: HubState) {
  window.sidebar.restoreState(state.sidebar);
  window.tabs.restoreState(state.tabs);
}

setInterval(() => {
  window.sendMainMessage("save-state", saveState());
}, STATE_SAVE_PERIOD_MS);

setInterval(() => {
  window.sendMainMessage("save-type-memory", window.typeMemory);
}, TYPE_MEMORY_SAVE_PERIOD_MS);

// MANAGE DRAGGING

window.startDrag = (x, y, offsetX, offsetY, data) => {
  dragActive = true;
  dragOffsetX = offsetX;
  dragOffsetY = offsetY;
  dragLastX = x;
  dragLastY = y;
  dragData = data;

  DRAG_ITEM.hidden = false;
  DRAG_ITEM.style.left = (x - offsetX).toString() + "px";
  DRAG_ITEM.style.top = (y - offsetY).toString() + "px";
  document.body.style.cursor = "grabbing";
};

function dragMove(x: number, y: number) {
  if (dragActive) {
    DRAG_ITEM.style.left = (x - dragOffsetX).toString() + "px";
    DRAG_ITEM.style.top = (y - dragOffsetY).toString() + "px";
    dragLastX = x;
    dragLastY = y;
    window.dispatchEvent(
      new CustomEvent("drag-update", {
        detail: { end: false, x: x, y: y, data: dragData }
      })
    );
  }
}
window.addEventListener("pointermove", (event) => {
  if (!event.isPrimary || event.pointerType === "touch") return;
  dragMove(event.clientX, event.clientY);
});
window.addEventListener(
  "touchmove",
  (event) => {
    if (dragActive && event.touches.length > 0) {
      event.preventDefault();
      dragMove(event.touches[0].clientX, event.touches[0].clientY);
    }
  },
  { passive: false }
);

function dragEnd() {
  if (dragActive) {
    dragActive = false;
    DRAG_ITEM.hidden = true;
    document.body.style.cursor = "";
    window.dispatchEvent(
      new CustomEvent("drag-update", {
        detail: { end: true, x: dragLastX, y: dragLastY, data: dragData }
      })
    );
  }
}
window.addEventListener("pointerup", (event) => {
  if (!event.isPrimary || event.pointerType === "touch") return;
  dragEnd();
});
window.addEventListener("pointercancel", (event) => {
  if (!event.isPrimary || event.pointerType === "touch") return;
  dragEnd();
});
window.addEventListener("touchend", (event) => {
  if (event.touches.length === 0) {
    dragEnd();
  }
});
window.addEventListener("touchcancel", () => {
  dragEnd();
});

// FPS MEASUREMENT

const fpsDiv = document.getElementsByClassName("fps")[0] as HTMLElement;
const sampleLength = 10;
let frameTimes: number[] = [];
let periodic = () => {
  frameTimes.push(window.performance.now());
  while (frameTimes.length > sampleLength) {
    frameTimes.shift();
  }
  let fps = 0;
  if (frameTimes.length > 1) {
    let avgFrameTime = (frameTimes[frameTimes.length - 1] - frameTimes[0]) / (frameTimes.length - 1);
    fps = 1000 / avgFrameTime;
  }
  fpsDiv.hidden = !window.fps;
  if (window.fps) {
    fpsDiv.innerText =
      "FPS: " +
      fps.toLocaleString(undefined, { useGrouping: false, minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  window.requestAnimationFrame(periodic);
};
window.requestAnimationFrame(periodic);

// DATA SOURCE HANDLING

window.getLoadingFields = () => {
  let output: Set<string> = new Set();
  historicalSources.forEach((entry) => {
    entry.source.getLoadingFields().forEach((field) => output.add(field));
  });
  return output;
};

/** Connects to a historical data source. */
function startHistorical(path: string, clear = true, merge = false) {
  clear = clear || !merge;
  let originalTimelineRange: null | [number, number] = null;
  let originalTimelineIsMaxZoom: null | boolean = null;
  if (clear) {
    historicalSources.forEach((entry) => entry.source.stop());
    historicalSources = [];
    originalTimelineRange = window.selection.getTimelineRange();
    originalTimelineIsMaxZoom = window.selection.getTimelineIsMaxZoom();
    window.log = new Log();
    window.sidebar.refresh();
    window.tabs.refresh();
  }

  liveSource?.stop();
  window.tuner = null;
  liveActive = false;
  liveConnected = false;
  setLoading(null);

  let updateLoading = () => {
    if (historicalSources.every((entry) => entry.progress === null)) {
      historicalSources.forEach((entry) => (entry.progressIncluded = false));
    }

    let totalProgress = 0;
    let progressCount = 0;
    historicalSources.forEach((entry) => {
      if (!entry.progressIncluded) return;
      totalProgress += entry.progress === null ? 1 : entry.progress;
      progressCount++;
    });

    if (progressCount === 0) {
      setLoading(null);
    } else {
      setLoading(totalProgress / progressCount);
    }
  };

  let source = new HistoricalDataSource();
  let sourceEntry = { source: source, path: path, progress: 0, progressIncluded: true } as {
    source: HistoricalDataSource;
    path: string;
    progress: number | null;
    progressIncluded: boolean;
  };
  historicalSources.push(sourceEntry);
  source.openFile(
    window.log,
    path,
    merge ? "/" + MERGE_PREFIX + (historicalSources.length - 1).toString() : "",
    (status: HistoricalDataSourceStatus) => {
      if (historicalSources.length === 1) {
        let components = historicalSources[0].path.split(window.platform === "win32" ? "\\" : "/");
        logFriendlyName = components[components.length - 1];
      } else {
        logFriendlyName = t("hub.logs.multipleFiles", { count: historicalSources.length });
      }
      switch (status) {
        case HistoricalDataSourceStatus.Reading:
        case HistoricalDataSourceStatus.DecodingInitial:
          setWindowTitle(logFriendlyName, t("hub.logs.statusLoading"));
          break;
        case HistoricalDataSourceStatus.DecodingField:
        case HistoricalDataSourceStatus.Idle:
          setWindowTitle(logFriendlyName);
          sourceEntry.progress = null;
          updateLoading();
          if (originalTimelineRange !== null && originalTimelineIsMaxZoom !== null) {
            window.selection.setTimelineRange(originalTimelineRange, originalTimelineIsMaxZoom);
            let newTimelineRange = window.selection.getTimelineRange();
            if (window.selection.getTimelineIsMaxZoom() && originalTimelineRange[0] >= 0 && newTimelineRange[0] < 0) {
              // If the new log data made the locked range negative, limit to positive values
              window.selection.setTimelineRange([0, newTimelineRange[1]], false);
            }
            originalTimelineRange = null;
            originalTimelineIsMaxZoom = null;
          }
          break;
        case HistoricalDataSourceStatus.Error:
          setWindowTitle(logFriendlyName, t("hub.logs.statusError"));
          sourceEntry.progress = null;
          updateLoading();
          let isCSV = path.endsWith(".csv");
          let message = isCSV ? t("hub.logs.openErrorCsv") : t("hub.logs.openErrorFallback");
          if (source.getCustomError() !== null) {
            message = source.getCustomError()!;
          }
          window.sendMainMessage("error", {
            title: t("hub.logs.openErrorTitle"),
            content: message
          });
          break;
        case HistoricalDataSourceStatus.Stopped:
          break;
      }
    },
    (progress: number) => {
      sourceEntry.progress = progress;
      updateLoading();
    },
    (hasNewFields: boolean) => {
      window.sidebar.refresh();
      if (hasNewFields) window.tabs.refresh();
    }
  );
}

/** Connects to a live data source. */
function startLive(sourceType: "robot" | "sim" | "ds") {
  historicalSources.forEach((entry) => entry.source.stop());
  historicalSources = [];
  liveSource?.stop();
  publisher?.stop();
  liveActive = true;
  setLoading(null);

  if (!window.preferences) return;
  if (sourceType === "ds") {
    liveSource = new NT4Source(NT4Mode.DriverStation, sourceType);
  } else {
    switch (window.preferences.liveMode) {
      case "nt4":
        liveSource = new NT4Source(NT4Mode.Default, sourceType);
        break;
      case "nt4-akit":
        liveSource = new NT4Source(NT4Mode.AdvantageKit, sourceType);
        break;
      case "nt4-systemcore":
        liveSource = new NT4Source(NT4Mode.Systemcore, sourceType);
        break;
      case "phoenix":
        liveSource = new PhoenixDiagnosticsSource();
        break;
      case "rlog":
        liveSource = new RLOGServerSource();
        break;
      case "ftcdashboard":
        liveSource = new FTCDashboardSource();
        break;
    }
  }

  let address = "";
  if (IS_LITE) {
    address = window.location.hostname;
  } else if (sourceType === "sim" || sourceType === "ds") {
    address = "127.0.0.1";
  } else {
    if (window.preferences) {
      address = getRobotAddress(window.preferences, window.platform);
    }
  }

  let displayName = DISTRIBUTION === Distribution.LiteDS ? t("hub.live.name") : address;

  liveSource.connect(
    address,
    (status: LiveDataSourceStatus) => {
      switch (status) {
        case LiveDataSourceStatus.Connecting:
          setWindowTitle(displayName, t("hub.live.statusSearching"));
          break;
        case LiveDataSourceStatus.Active:
          setWindowTitle(displayName);
          break;
        case LiveDataSourceStatus.Error:
          setWindowTitle(displayName, t("hub.live.statusError"));
          window.sendMainMessage("error", {
            title: t("hub.live.connectErrorTitle"),
            content: t("hub.live.connectErrorContent")
          });
          break;
      }

      if (status !== LiveDataSourceStatus.Active) {
        window.selection.setLiveDisconnected();
      }
    },
    (log: Log, timeSupplier: () => number) => {
      liveConnected = true;
      window.log = log;
      window.selection.setLiveConnected(timeSupplier);
      window.sidebar.refresh();
      window.tabs.refresh();
    }
  );
  window.tuner = liveSource.getTuner();
}

// File dropped on window
document.addEventListener("dragover", (event) => {
  event.preventDefault();
});
document.addEventListener("drop", (event) => {
  event.preventDefault();
  event.stopPropagation();

  if (event.dataTransfer) {
    if (!IS_LITE) {
      let files: string[] = [];
      for (const file of event.dataTransfer.files) {
        files.push(window.electron.getFilePath(file));
      }
      if (files.length > 0) {
        window.sendMainMessage("open-files-request", { files: files });
      }
    } else if (DISTRIBUTION === Distribution.LiteDS) {
      let files: File[] = Array.from(event.dataTransfer.files);
      if (files.length > 0) {
        window.sendMainMessage("open-files-request", { files: files });
      }
    }
  }
});

// MAIN MESSAGE HANDLING

window.sendMainMessage = (name: string, data?: any) => {
  if (window.messagePort !== null) {
    let message: NamedMessage = { name: name, data: data };
    window.messagePort.postMessage(message);
  }
};

window.addEventListener("message", (event) => {
  if (event.data === "port") {
    window.messagePort = event.ports[0];
    window.messagePort.onmessage = (event) => {
      let message: NamedMessage = event.data;
      handleMainMessage(message);
    };
  }
});

UPDATE_BUTTON.addEventListener("click", () => {
  window.sendMainMessage("prompt-update");
});

FEEDBACK_BUTTON.addEventListener("click", () => {
  window.sendMainMessage("open-feedback");
});

if (window.lang !== "en-US") {
  document.documentElement.style.setProperty("--show-feedback-button", "1");
  FEEDBACK_BUTTON.hidden = false;
}

// Update touch bar slider position
setInterval(() => {
  if (window.platform === "darwin") {
    let range = window.log.getTimestampRange();
    let liveTime = window.selection.getCurrentLiveTime();
    if (liveTime !== null) {
      range[1] = liveTime;
    }
    let selectedTime = window.selection.getSelectedTime();
    if (selectedTime === null) {
      selectedTime = range[0];
    }
    let timePercent = clampValue(scaleValue(selectedTime, range, [0, 1]), 0, 1);
    window.sendMainMessage("update-touch-bar-slider", timePercent);
  }
}, 1000 / 60);

async function handleMainMessage(message: NamedMessage) {
  switch (message.name) {
    case "show-when-ready":
      // Wait for DOM updates to finish
      window.requestAnimationFrame(() => {
        window.sendMainMessage("show");
      });
      break;

    case "restore-state":
      restoreState(message.data);
      break;

    case "restore-type-memory":
      window.typeMemory = message.data;
      break;

    case "set-fullscreen":
      window.isFullscreen = message.data;
      updateFancyWindow();
      break;

    case "set-focused":
      window.isFocused = message.data;
      Array.from(document.getElementsByTagName("button")).forEach((button) => {
        if (window.isFocused) {
          button.classList.remove("blurred");
        } else {
          button.classList.add("blurred");
        }
      });
      break;

    case "set-battery":
      window.isBattery = message.data;
      break;

    case "set-version":
      window.platform = message.data.platform;
      window.platformRelease = message.data.platformRelease;
      window.platformArch = message.data.platformArch;
      window.appVersion = message.data.appVersion;
      updateFancyWindow();
      break;

    case "set-preferences":
      window.preferences = message.data;
      break;

    case "set-assets":
      if (JSON.stringify(window.assets) !== JSON.stringify(message.data)) {
        let oldHadFailed = window.assets && window.assets.loadFailures.length > 0;
        let newHasFailed = message.data && message.data.loadFailures.length > 0;
        window.assets = message.data;
        window.tabs.newAssets();

        // Alert about failed assets
        if (newHasFailed) {
          console.warn(
            "Failed to load: " +
              window.assets!.loadFailures.join(", ") +
              ". Check that all assets follow the format described in the AdvantageScope documentation."
          );
        }
        if (newHasFailed && !oldHadFailed) {
          window.sendMainMessage("error", {
            title: t("hub.assets.loadFailedTitle"),
            content: t("hub.assets.loadFailedContent")
          });
        }
        if (!newHasFailed && oldHadFailed) {
          console.log("All assets loaded successfully");
        }
      }
      break;

    case "set-active-satellites":
      window.tabs.setActiveSatellites(message.data);
      break;

    case "set-active-xr-uuid":
      window.tabs.setActiveXRUUID(message.data);
      break;

    case "call-selection-setter":
      let uuid: string = message.data.uuid;
      let name: string = message.data.name;
      let args: any[] = message.data.args;
      if (window.tabs.isValidUUID(uuid)) {
        switch (name) {
          case "setHoveredTime":
            window.selection.setHoveredTime(args[0]);
            break;
          case "setSelectedTime":
            window.selection.setSelectedTime(args[0]);
            break;
          case "goIdle":
            window.selection.goIdle();
            break;
          case "play":
            window.selection.play();
            break;
          case "pause":
            window.selection.pause();
            break;
          case "togglePlayback":
            window.selection.togglePlayback();
            break;
          case "lock":
            window.selection.lock();
            break;
          case "unlock":
            window.selection.unlock();
            break;
          case "toggleLock":
            window.selection.toggleLock();
            break;
          case "stepCycle":
            window.selection.stepCycle(args[0]);
            break;
          case "setGrabZoomRange":
            window.selection.setGrabZoomRange(args[0]);
            break;
          case "finishGrabZoom":
            window.selection.finishGrabZoom();
            break;
          case "applyTimelineScroll":
            window.selection.applyTimelineScroll(args[0], args[1], args[2], args[3]);
            break;
        }
      }
      break;

    case "zoom-enabled":
      {
        let enabledData = getEnabledData(window.log);
        let range = window.log.getTimestampRange();
        let firstEnableIndex = enabledData === null ? -1 : enabledData.values.findIndex((value) => value);
        let lastDisableIndex = -1;
        if (firstEnableIndex !== -1) {
          range[0] = enabledData!.timestamps[firstEnableIndex];

          lastDisableIndex = enabledData === null ? -1 : enabledData.values.findLastIndex((value) => !value);
          if (
            enabledData !== null &&
            enabledData.values.length > 0 &&
            enabledData.values[enabledData.values.length - 1]
          ) {
            // Last value was enabled
            lastDisableIndex = -1;
          }
          if (lastDisableIndex < firstEnableIndex) lastDisableIndex = -1;
          if (lastDisableIndex !== -1) range[1] = enabledData!.timestamps[lastDisableIndex];
        }
        window.selection.unlock();
        window.selection.setTimelineRange(range, false);
      }
      break;

    case "show-update-button":
      document.documentElement.style.setProperty("--show-update-button", message.data ? "1" : "0");
      UPDATE_BUTTON.hidden = !message.data;
      break;

    case "show-feedback-button":
      if (window.lang !== "en-US") {
        document.documentElement.style.setProperty("--show-feedback-button", "1");
        FEEDBACK_BUTTON.hidden = false;
      } else {
        document.documentElement.style.setProperty("--show-feedback-button", message.data ? "1" : "0");
        FEEDBACK_BUTTON.hidden = !message.data;
      }
      break;

    case "historical-data":
      historicalSources.forEach((entry) => {
        entry.source.handleMainMessage(message.data);
      });
      break;

    case "historical-progress":
      historicalSources.forEach((entry) => {
        entry.source.handleProgressMessage(message.data);
      });
      break;

    case "live-data":
      if (liveSource !== null) {
        liveSource.handleMainMessage(message.data);
      }
      break;

    case "open-files":
      let files: string[] = message.data.files;
      let merge: boolean = message.data.merge;

      if (isExporting) {
        window.sendMainMessage("error", {
          title: t("hub.logs.cannotOpenTitle", { count: files.length }),
          content: t("hub.logs.waitExport")
        });
      } else if (merge && (liveActive || historicalSources.length === 0)) {
        window.sendMainMessage("error", {
          title: t("hub.logs.cannotInsertTitle", { count: files.length }),
          content: t("hub.logs.noLogsLoaded")
        });
      } else {
        files.forEach((file, index) => {
          if (merge) {
            startHistorical(file, false, true);
          } else {
            startHistorical(file, index === 0, files.length > 1);
          }
        });
      }
      break;

    case "start-live":
      if (isExporting) {
        window.sendMainMessage("error", {
          title: t("hub.live.cannotConnectTitle"),
          content: t("hub.live.cannotConnectContent")
        });
      } else {
        startLive(message.data);
      }
      break;

    case "start-publish":
      if (liveActive) {
        window.sendMainMessage("error", {
          title: t("hub.live.cannotPublishTitle"),
          content: t("hub.live.cannotPublishLive")
        });
      } else if (!("NT" in window.log.getFieldTree())) {
        window.sendMainMessage("error", {
          title: t("hub.live.cannotPublishTitle"),
          content: t("hub.live.cannotPublishNoNt")
        });
      } else {
        // Start mock progress
        let mockProgress = 0;
        let mockProgressStart = new Date().getTime();
        let mockProgressInterval = setInterval(() => {
          mockProgress = calcMockProgress((new Date().getTime() - mockProgressStart) / 1000, 1);
          setLoading(mockProgress);
        }, 1000 / 60);

        // Load missing fields
        if (historicalSources.length > 0) {
          await historicalSources[0].source.loadAllFields(); // Root NT table is always from the first source
        }
        clearInterval(mockProgressInterval);

        // Start publisher
        publisher?.stop();
        publisher = new NT4Publisher(message.data, (status) => {
          if (logFriendlyName === null) return;
          switch (status) {
            case NT4PublisherStatus.Connecting:
              setWindowTitle(logFriendlyName, t("hub.live.publishSearching"));
              break;
            case NT4PublisherStatus.Active:
              setWindowTitle(logFriendlyName, t("hub.live.publishActive"));
              break;
            case NT4PublisherStatus.Stopped:
              setWindowTitle(logFriendlyName);
              break;
          }
        });
      }
      break;

    case "stop-publish":
      publisher?.stop();
      break;

    case "set-playback-options":
      window.selection.setPlaybackSpeed(message.data.speed);
      window.selection.setPlaybackLooping(message.data.looping);
      break;

    case "toggle-sidebar":
      window.sidebar.toggleVisible();
      break;

    case "toggle-controls":
      window.tabs.toggleControlsVisible();
      break;

    case "new-tab":
      window.tabs.addTab(message.data);
      break;

    case "new-satellite":
      window.tabs.newSatellite();
      break;

    case "move-tab":
      window.tabs.setSelected(window.tabs.getSelectedTab() + message.data);
      break;

    case "shift-tab":
      window.tabs.shift(window.tabs.getSelectedTab(), message.data);
      break;

    case "close-tab":
      window.tabs.close(window.tabs.getSelectedTab(), message.data);
      break;

    case "rename-tab":
      window.tabs.renameTab(message.data.index, message.data.name);
      break;

    case "source-list-type-response":
      {
        let uuid: string = message.data.uuid;
        let state: SourceListItemState = message.data.state;
        if (uuid in SourceList.typePromptCallbacks) {
          SourceList.typePromptCallbacks[uuid](state);
        }
      }
      break;

    case "source-list-related-response":
      {
        let uuid: string = message.data.uuid;
        let action: "replace" | "add" = message.data.action;
        let keys: string[] = message.data.keys;
        if (uuid in SourceList.relatedPromptCallbacks) {
          SourceList.relatedPromptCallbacks[uuid](action, keys);
        }
      }
      break;

    case "console-field-response":
      {
        let uuid: string = message.data.uuid;
        let key: string = message.data.key;
        if (uuid in ConsoleController.fieldPromptCallbacks) {
          ConsoleController.fieldPromptCallbacks[uuid](key);
        }
      }
      break;

    case "sidebar-jump-to-field":
      window.sidebar.jumpToField(message.data.key, message.data.isTreePath);
      break;

    case "sidebar-select-fields":
      window.sidebar.selectFields(message.data);
      break;

    case "source-list-clear-response":
      {
        let uuid: string = message.data.uuid;
        if (uuid in SourceList.clearPromptCallbacks) {
          SourceList.clearPromptCallbacks[uuid]();
        }
      }
      break;

    case "set-robot-mode-visible":
      window.tabs.setRobotModeVisible(message.data.showRobotMode);
      break;

    case "edit-axis":
      window.tabs.editAxis(
        message.data.legend,
        message.data.lockedRange,
        message.data.unitConversion,
        message.data.filter
      );
      break;

    case "clear-axis":
      window.tabs.clearAxis(message.data);
      break;

    case "set-3d-camera":
      window.tabs.set3DCamera(message.data);
      break;

    case "set-2d-camera":
      window.tabs.set2DCamera(message.data);
      break;

    case "edit-fov":
      window.tabs.setFov(message.data);
      break;

    case "add-table-range":
      window.tabs.addTableRange(message.data.controllerUUID, message.data.rendererUUID, message.data.range);
      break;

    case "video-data":
      window.tabs.processVideoData(message.data);
      break;

    case "start-export":
      let logPath = historicalSources.length > 0 ? historicalSources[0].path : null;
      if (isExporting) {
        window.sendMainMessage("error", {
          title: t("hub.export.cannotExportTitle"),
          content: t("hub.export.waitExport")
        });
      } else if (logPath === null && !liveConnected) {
        window.sendMainMessage("error", {
          title: t("hub.export.cannotExportTitle"),
          content: t("hub.export.noLogs")
        });
      } else {
        setExporting(true);
        const incompleteWarning =
          liveConnected &&
          (window.preferences?.liveSubscribeMode === "low-bandwidth" || window.preferences?.liveMode === "phoenix");
        window.sendMainMessage("prompt-export", {
          path: logPath,
          incompleteWarning: incompleteWarning
        });
      }
      break;

    case "cancel-export":
      setExporting(false);
      break;

    case "prepare-export":
      // Start mock progress
      let mockProgress = 0;
      let mockProgressStart = new Date().getTime();
      let mockProgressInterval = setInterval(() => {
        mockProgress = calcMockProgress((new Date().getTime() - mockProgressStart) / 1000, 0.25);
        setLoading(mockProgress);
      }, 1000 / 60);

      // Load missing fields
      await Promise.all(historicalSources.map((entry) => entry.source.loadAllFields()));

      try {
        // Convert to export format
        const content = await WorkerManager.request(
          "../bundles/exportWorker.js",
          {
            options: message.data.options,
            log: window.log.toSerialized()
          },
          (progress: number) => {
            clearInterval(mockProgressInterval);
            setLoading(scaleValue(progress, [0, 1], [mockProgress, 1]));
          }
        );
        window.sendMainMessage("write-export", {
          path: message.data.path,
          content: content
        });
      } catch {
        window.sendMainMessage("error", {
          title: t("hub.export.failedTitle"),
          content: t("hub.export.failedContent")
        });
        setLoading(null);
      } finally {
        setExporting(false);
      }
      break;

    case "finish-export":
      setLoading(null);
      break;

    case "export-child-log":
      {
        let key: string = message.data.key;
        let path: string = message.data.path;
        let rawData = window.log.getRaw(key, -Infinity, Infinity, { includeDuplicates: true });
        if (!rawData || rawData.values.length === 0) {
          window.sendMainMessage("error", {
            title: t("hub.export.cannotExportOriginalTitle"),
            content: t("hub.export.cannotExportOriginalContent")
          });
        } else {
          let totalLength = rawData.values.reduce((sum, arr) => sum + arr.length, 0);
          let concatenated = new Uint8Array(totalLength);
          let arrayOffset = 0;
          for (let i = 0; i < rawData.values.length; i++) {
            concatenated.set(rawData.values[i], arrayOffset);
            arrayOffset += rawData.values[i].length;
            if (i % 1000 === 0) {
              await new Promise((resolve) => setTimeout(resolve, 0));
            }
          }
          window.sendMainMessage("write-export", {
            path: path,
            content: concatenated
          });
        }
      }
      break;

    case "update-touch-bar-slider":
      let range = window.log.getTimestampRange();
      let liveTime = window.selection.getCurrentLiveTime();
      if (liveTime !== null) {
        range[1] = liveTime;
      }
      window.selection.setSelectedTime(scaleValue(message.data, [0, 1], range));
      break;

    default:
      console.warn("Unknown message from main process", message);
      break;
  }
}

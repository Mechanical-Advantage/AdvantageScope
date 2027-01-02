// Copyright (c) 2021-2027 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { createDecompressStream } from "@napi-rs/lzma/xz";
import { parseREVLOG } from "@rev-robotics/revlog-converter";
import { hex } from "color-convert";
import {
  app,
  BrowserWindow,
  BrowserWindowConstructorOptions,
  clipboard,
  dialog,
  FileFilter,
  ipcMain,
  Menu,
  MessageChannelMain,
  MessagePortMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
  screen,
  shell,
  TitleBarOverlay,
  TouchBar,
  TouchBarSlider
} from "electron";
import fs from "fs";
import { TFunction } from "i18next";
import jsonfile from "jsonfile";
import net from "net";
import os from "os";
import path from "path";
import { Client, FileEntry, Stats } from "ssh2";
import { Writable } from "stream";
import { getBestLanguage, setupI18n } from "../../i18n/i18n";
import { AdvantageScopeAssets } from "../../shared/AdvantageScopeAssets";
import ButtonRect from "../../shared/ButtonRect";
import { ensureThemeContrast } from "../../shared/Colors";
import ExportOptions from "../../shared/ExportOptions";
import { Field2dCameraMode } from "../../shared/Field2dCameraMode";
import LineGraphFilter from "../../shared/LineGraphFilter";
import { LOCALIZATION_FEEDBACK_FORMS } from "../../shared/LocalizationFeedbackForms";
import NamedMessage from "../../shared/NamedMessage";
import Preferences, { DEFAULT_PREFS, getLiveModeName, LiveMode, mergePreferences } from "../../shared/Preferences";
import {
  getSourceListPrefix,
  isChildOf,
  SourceListConfig,
  SourceListItemState,
  SourceListTypeMemory,
  tOption,
  tType,
  tValue
} from "../../shared/SourceListConfig";
import TabType, { getAllTabTypes, getDefaultTabTitle, getTabAccelerator, getTabIcon } from "../../shared/TabType";
import { BUILD_DATE, COPYRIGHT, DISTRIBUTION, Distribution, formatVersion } from "../../shared/buildConstants";
import { Units } from "../../shared/units";
import { createUUID, DS_LOG_HEADER_LENGTH, formatDate, getWpilibDocsUrl, isDsLogHeader } from "../../shared/util";
import { GITHUB_REPOSITORY } from "../github";
import { getDefaultDsLayout } from "../lite/dsLayout";
import {
  AKIT_PATH_INPUT,
  AKIT_PATH_INPUT_PERIOD,
  AKIT_PATH_OUTPUT,
  APP_VERSION,
  DOWNLOAD_CONNECT_TIMEOUT_MS,
  DOWNLOAD_REFRESH_INTERVAL_MS,
  DOWNLOAD_RETRY_DELAY_MS,
  DOWNLOAD_ROBORIO_PASSWORD,
  DOWNLOAD_ROBORIO_USERNAME,
  DOWNLOAD_SYSTEMCORE_PASSWORD,
  DOWNLOAD_SYSTEMCORE_USERNAME,
  HUB_DEFAULT_HEIGHT,
  HUB_DEFAULT_WIDTH,
  PREFS_FILENAME,
  RECENT_UNITS_FILENAME,
  RLOG_CONNECT_TIMEOUT_MS,
  RLOG_DATA_TIMEOUT_MS,
  RLOG_HEARTBEAT_DATA,
  RLOG_HEARTBEAT_DELAY_MS,
  SATELLITE_DEFAULT_HEIGHT,
  SATELLITE_DEFAULT_WIDTH,
  TYPE_MEMORY_FILENAME,
  WINDOW_ICON
} from "./ElectronConstants";
import StateTracker, { ApplicationState, SatelliteWindowState, WindowState } from "./StateTracker";
import UpdateChecker from "./UpdateChecker";
import { VideoProcessor } from "./VideoProcessor";
import { XRControls } from "./XRControls";
import { XRServer } from "./XRServer";
import { getAssetDownloadStatus, startAssetDownloadLoop } from "./assetDownloader";
import { createAssetFolders, getUserAssetsPath, loadAssets } from "./assetLoader";
import {
  delayBetaSurvey,
  isAlpha,
  isBeta,
  isBetaExpired,
  isBetaWelcomeComplete,
  openBetaSurvey,
  saveBetaWelcomeComplete,
  shouldPromptBetaSurvey
} from "./betaUtil";
import {
  buildAppMenuSystemItems,
  buildEditMenu,
  buildMenuFromTemplate,
  buildViewMenu,
  buildWindowMenu,
  createMenuItem
} from "./menuBuilder";
import { getOwletDownloadStatus, startOwletDownloadLoop } from "./owletDownloadLoop";
import { checkHootIsPro, convertHoot, CTRE_LICENSE_URL } from "./owletInterface";

declare global {
  var t: TFunction;
}

// Global variables
let hubWindows: BrowserWindow[] = []; // Ordered by last focus time (recent first)
let downloadWindow: BrowserWindow | null = null;
let prefsWindow: BrowserWindow | null = null;
let licensesWindow: BrowserWindow | null = null;
let satelliteWindows: { [id: string]: BrowserWindow[] } = {};
let windowPorts: { [id: number]: MessagePortMain } = {};
let hubTouchBarSliders: { [id: number]: TouchBarSlider } = {};
let hubExportingIds: Set<number> = new Set();
let ctreLicensePrompt: Promise<void> | null = null;
let menuTemplate: (Electron.MenuItemConstructorOptions | Electron.MenuItem)[] | null = null;

let stateTracker = new StateTracker();
let updateChecker = new UpdateChecker();
let firstOpenPath: string | null = null; // Cache path to open immediately

let advantageScopeAssets: AdvantageScopeAssets = {
  field2ds: [],
  field3ds: [],
  robots: [],
  joysticks: [],
  loadFailures: []
};
XRServer.assetsSupplier = () => advantageScopeAssets;

// Live RLOG variables
let rlogSockets: { [id: number]: net.Socket } = {};
let rlogSocketTimeouts: { [id: number]: NodeJS.Timeout } = {};
let rlogDataArrays: { [id: number]: Uint8Array } = {};

// Download variables
let downloadClient: Client | null = null;
let downloadRetryTimeout: NodeJS.Timeout | null = null;
let downloadRefreshInterval: NodeJS.Timeout | null = null;
let downloadAddress: string = "";
let downloadPath: string = "";
let downloadFileSizeCache: { [id: string]: number } = {};
let downloadDevice: "systemcore" | "roborio" = "systemcore";
let downloadAuthFailedOnce: boolean = false;

// WINDOW MESSAGE HANDLING

/**
 * Sends a message to a single window.
 * @param window The window target
 * @param name The name of the message
 * @param data Arbitrary data to include
 * @returns Whether the operation was successful
 */
function sendMessage(window: BrowserWindow, name: string, data?: any): boolean {
  try {
    windowPorts[window.id].postMessage({ name: name, data: data });
  } catch (e) {
    return false;
  }
  return true;
}

/** Sends the current preferences to all windows (including USB menu bar setting) */
function sendAllPreferences() {
  let data: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
  nativeTheme.themeSource = data.theme;
  hubWindows.forEach((window) => {
    if (!window.isDestroyed()) {
      sendMessage(window, "set-preferences", data);
    }
  });
  Object.values(satelliteWindows).forEach((satelliteArray) => {
    satelliteArray.forEach((satellite) => {
      if (!satellite.isDestroyed()) {
        sendMessage(satellite, "set-preferences", data);
      }
    });
  });
  if (downloadWindow !== null && !downloadWindow.isDestroyed()) sendMessage(downloadWindow, "set-preferences", data);
  if (menuTemplate !== null) {
    let autoString = t("menu.file.defaultWithMode", { mode: getLiveModeName(data.liveMode) });
    (
      (menuTemplate[1].submenu as Electron.MenuItemConstructorOptions[])[2]
        .submenu as Electron.MenuItemConstructorOptions[]
    )[0].label = autoString;
    (
      (menuTemplate[1].submenu as Electron.MenuItemConstructorOptions[])[3]
        .submenu as Electron.MenuItemConstructorOptions[]
    )[0].label = autoString;
    (menuTemplate[0].submenu as Electron.MenuItemConstructorOptions[])[7].checked = data.userAssetsFolder !== null;
    (menuTemplate[1].submenu as Electron.MenuItemConstructorOptions[])[7].checked =
      data.systemcoreStaticAddress === "usb";
    (menuTemplate[1].submenu as Electron.MenuItemConstructorOptions[])[8].checked =
      data.systemcoreStaticAddress === "wifi";
    let menu = buildMenuFromTemplate(menuTemplate);
    Menu.setApplicationMenu(menu);
    BrowserWindow.getAllWindows().forEach((w) => {
      if (!hubWindows.includes(w)) w.setMenu(null);
    });
  }
}

/** Sends the current set of assets to all windows. */
function sendAssets() {
  Object.values(satelliteWindows).forEach((windowCollection) => {
    windowCollection.forEach((window) => {
      if (!window.isDestroyed()) {
        sendMessage(window, "set-assets", advantageScopeAssets);
      }
    });
  });
  hubWindows.forEach((window) => {
    if (!window.isDestroyed()) {
      sendMessage(window, "set-assets", advantageScopeAssets);
    }
  });
}

/** Sends the list of active satellites to all hub windows. */
function sendActiveSatellites() {
  let activeSatellites: string[] = [];
  Object.entries(satelliteWindows).forEach(([uuid, windows]) => {
    if (windows.length > 0) {
      activeSatellites.push(uuid);
    }
  });
  hubWindows.forEach((window) => {
    sendMessage(window, "set-active-satellites", activeSatellites);
  });
}

// Send XR state to all hub windows
XRControls.addSourceUUIDCallback((uuid) => {
  hubWindows.forEach((window) => {
    sendMessage(window, "set-active-xr-uuid", uuid);
  });
});

/**
 * Process a message from a hub window.
 * @param window The source hub window
 * @param message The received message
 */
async function handleHubMessage(window: BrowserWindow, message: NamedMessage) {
  if (window.isDestroyed()) return;
  let windowId = window.id;
  switch (message.name) {
    case "show":
      window.show();
      break;

    case "alert":
      dialog.showMessageBox(window, {
        type: "info",
        title: t("main.warnings.alert"),
        message: message.data.title,
        detail: message.data.content,
        icon: WINDOW_ICON
      });
      break;

    case "open-files-request":
      openFilesSmart(message.data.files, window);
      break;

    case "error":
      dialog.showMessageBox(window, {
        type: "error",
        title: t("main.warnings.error"),
        message: message.data.title,
        detail: message.data.content,
        icon: WINDOW_ICON
      });
      break;

    case "save-state":
      stateTracker.saveRendererState(window, message.data);
      break;

    case "save-type-memory":
      let typeMemory: SourceListTypeMemory = fs.existsSync(TYPE_MEMORY_FILENAME)
        ? jsonfile.readFileSync(TYPE_MEMORY_FILENAME)
        : {};
      let originalTypeMemoryStr = JSON.stringify(typeMemory);
      Object.entries(message.data as SourceListTypeMemory).forEach(([memoryId, fields]) => {
        if (memoryId in typeMemory) {
          typeMemory[memoryId] = { ...typeMemory[memoryId], ...fields };
        } else {
          typeMemory[memoryId] = fields;
        }
      });
      let newTypeMemoryStr = JSON.stringify(typeMemory);
      if (originalTypeMemoryStr !== newTypeMemoryStr) {
        await jsonfile.writeFile(TYPE_MEMORY_FILENAME, typeMemory);
      }
      break;

    case "update-preferences":
      {
        let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
        mergePreferences(prefs, message.data);
        jsonfile.writeFileSync(PREFS_FILENAME, prefs);
        sendAllPreferences();
      }
      break;

    case "prompt-update":
      updateChecker.showPrompt();
      break;

    case "open-feedback":
      if (lang !== "en-US") {
        shell.openExternal(LOCALIZATION_FEEDBACK_FORMS[lang]);
      } else {
        shell.openExternal("https://github.com/" + GITHUB_REPOSITORY + "/issues/new/choose");
      }
      break;

    case "historical-start-raw":
      {
        const uuid: string = message.data.uuid;
        const data: Uint8Array = message.data.data;
        const extension: string = message.data.extension;

        // Prevent path traversal
        if (extension.includes("/") || extension.includes("\\") || extension.includes("..")) {
          sendMessage(window, "historical-data", {
            files: [null],
            error: t("main.logs.invalidExtension"),
            uuid: uuid
          });
          break;
        }

        let tempPath = path.join(app.getPath("temp"), "child_" + createUUID() + "." + extension);
        fs.writeFile(tempPath, data, (err) => {
          if (!err) {
            handleHubMessage(window, {
              name: "historical-start",
              data: {
                uuid: uuid,
                path: tempPath,
                deleteAfterRead: true
              }
            });
          } else {
            sendMessage(window, "historical-data", {
              files: [null],
              error: err.message,
              uuid: uuid
            });
          }
        });
      }
      break;

    case "historical-start":
      {
        // Record opened files
        const uuid: string = message.data.uuid;
        const logPath: string = message.data.path;
        if (!message.data.deleteAfterRead) {
          app.addRecentDocument(logPath);
          // Writing this file is a supplemental task, so we don't need to block/ensure success
          fs.writeFile(AKIT_PATH_OUTPUT, logPath, () => {});
        }

        // Send data if all file reads finished
        let completedCount = 0;
        let targetCount = 0;
        let errorMessage: null | string = null;
        let hasHootNonPro = false;
        let paths: string[] = typeof logPath === "string" ? [logPath] : logPath;
        let pathsToRemove: string[] = [];
        if (message.data.deleteAfterRead) {
          pathsToRemove.push(...paths);
        }

        let sendIfReady = () => {
          if (completedCount === targetCount) {
            if (message.data.deleteAfterRead) {
              paths.forEach((p) => {
                if (p.endsWith(".dslog")) {
                  let eventsPath = p.slice(0, p.length - 5) + "dsevents";
                  if (fs.existsSync(eventsPath)) pathsToRemove.push(eventsPath);
                }
              });
            }
            pathsToRemove.forEach((p) => {
              if (fs.existsSync(p)) fs.rmSync(p, { force: true });
            });

            sendMessage(window, "historical-data", {
              files: results,
              error: errorMessage,
              uuid: uuid
            });
            if (hasHootNonPro) {
              let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
              if (!prefs.skipHootNonProWarning) {
                dialog
                  .showMessageBox(window, {
                    type: "info",
                    title: t("main.warnings.alert"),
                    message: t("main.logs.limitedSignals"),
                    detail: t("main.logs.limitedSignalsDetail"),
                    checkboxLabel: t("main.buttons.dontShowAgain"),
                    icon: WINDOW_ICON
                  })
                  .then((response) => {
                    if (response.checkboxChecked) {
                      prefs.skipHootNonProWarning = true;
                      jsonfile.writeFileSync(PREFS_FILENAME, prefs);
                      sendAllPreferences();
                    }
                  });
              }
            }
          }
        };

        // Read data from file
        let results: (Buffer | null)[] = [null];
        let openPath = (path: string, callback: (buffer: Buffer) => void) => {
          fs.open(path, "r", (error, file) => {
            if (error) {
              completedCount++;
              sendIfReady();
              return;
            }
            fs.readFile(file, (error, buffer) => {
              completedCount++;
              if (!error) {
                callback(buffer);
              }
              sendIfReady();
            });
          });
        };
        if (logPath.endsWith(".dslog")) {
          // DSLog, open DSEvents too
          results = [null, null];
          targetCount += 2;
          openPath(logPath, (buffer) => (results[0] = buffer));
          openPath(logPath.slice(0, logPath.length - 5) + "dsevents", (buffer) => (results[1] = buffer));
        } else if (logPath.endsWith(".hoot")) {
          // Hoot, convert to WPILOG
          targetCount += 1;

          // Prompt for CTRE license if not accepted
          let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
          if (!prefs.ctreLicenseAccepted) {
            if (ctreLicensePrompt === null) {
              ctreLicensePrompt = new Promise(async (resolve) => {
                while (true) {
                  let response = await dialog.showMessageBox(window, {
                    type: "question",
                    title: t("main.warnings.alert"),
                    message: t("main.ctre.licenseTitle"),
                    detail: t("main.ctre.licenseDetail"),
                    checkboxLabel: t("main.buttons.iAgree"),
                    buttons: [t("main.buttons.viewLicense"), t("main.buttons.ok")],
                    defaultId: 1,
                    icon: WINDOW_ICON
                  });
                  if (response.response === 1) {
                    if (response.checkboxChecked) {
                      prefs.ctreLicenseAccepted = true;
                      jsonfile.writeFileSync(PREFS_FILENAME, prefs);
                      sendAllPreferences();
                    }
                    resolve();
                    break;
                  } else {
                    shell.openExternal(CTRE_LICENSE_URL);
                  }
                }
              });
            }
            await ctreLicensePrompt;
            ctreLicensePrompt = null;
          }

          // Check for license and open file
          prefs = jsonfile.readFileSync(PREFS_FILENAME);
          if (!prefs.ctreLicenseAccepted) {
            errorMessage = t("main.ctre.licenseRequired");
            completedCount++;
            sendIfReady();
          } else {
            checkHootIsPro(logPath)
              .then((isPro) => {
                hasHootNonPro = hasHootNonPro || !isPro;
              })
              .finally(() => {
                convertHoot(logPath)
                  .then((wpilogPath) => {
                    pathsToRemove.push(wpilogPath);
                    openPath(wpilogPath, (buffer) => {
                      results[0] = buffer;
                    });
                  })
                  .catch((reason) => {
                    if (typeof reason === "string") {
                      errorMessage = reason;
                    } else {
                      errorMessage = reason.message;
                    }
                    completedCount++;
                    sendIfReady();
                  });
              });
          }
        } else if (logPath.endsWith(".revlog")) {
          // REVLOG, convert to WPILOG
          targetCount += 1;

          try {
            let chunks: Buffer[] = [];
            let writable = new Writable({
              write(chunk, encoding, callback) {
                chunks.push(chunk);
                callback();
              }
            });
            await parseREVLOG(logPath, writable);
            results[0] = Buffer.concat(chunks);
            completedCount++;
            sendIfReady();
          } catch (err: any) {
            errorMessage = err.message;
            completedCount++;
            sendIfReady();
          }
        } else if (logPath.endsWith(".wpilogxz")) {
          // Externally compressed WPILOG, decompress
          targetCount += 1;
          fs.stat(logPath, (error, stats) => {
            if (error) {
              completedCount++;
              sendIfReady();
              return;
            }
            const totalSize = stats.size;
            const inputStream = fs.createReadStream(logPath, { highWaterMark: 64 * 1024 });
            const decompressor = createDecompressStream();
            const chunks: Buffer[] = [];
            let totalLength = 0;
            let bytesRead = 0;
            let lastProgress = 0;
            let completed = false;
            const finish = (failed = false) => {
              if (completed) return;
              completed = true;
              inputStream.destroy();
              if (!failed) {
                results[0] = Buffer.concat(chunks, totalLength);
              }
              completedCount++;
              sendIfReady();
            };
            inputStream.on("data", (chunk: Buffer | string) => {
              bytesRead += Buffer.byteLength(chunk);
              if (totalSize > 0) {
                const progress = Math.min(1, bytesRead / totalSize);
                if (progress - lastProgress > 0.01 || progress >= 1) {
                  lastProgress = progress;
                  sendMessage(window, "historical-progress", {
                    uuid: uuid,
                    progress: progress
                  });
                }
              }
            });
            inputStream.on("error", () => finish(true));
            inputStream.pipe(decompressor);
            decompressor.on("data", (chunk: Buffer) => {
              chunks.push(chunk);
              totalLength += chunk.length;
            });
            decompressor.on("error", () => finish(false));
            decompressor.on("end", () => finish(false));
          });
        } else {
          // Normal log, open normally
          targetCount += 1;
          openPath(logPath, (buffer) => (results[0] = buffer));
        }
      }
      break;

    case "frc-coordinate-system-warning":
      {
        let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
        if (prefs.skipFRCCoordinateSystemWarning) return;
        dialog
          .showMessageBox(window, {
            type: "info",
            title: t("main.warnings.alert"),
            message: t("main.coordinateSystem.legacyFrcMessage"),
            detail: t("main.coordinateSystem.legacyFrcDetail"),
            buttons: [t("main.buttons.ok")],
            checkboxLabel: t("main.buttons.dontShowAgain"),
            icon: WINDOW_ICON
          })
          .then((response) => {
            if (response.checkboxChecked) {
              prefs.skipFRCCoordinateSystemWarning = true;
              jsonfile.writeFileSync(PREFS_FILENAME, prefs);
              sendAllPreferences();
            }
          });
      }
      break;

    case "ftc-coordinate-system-warning":
      {
        let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
        if (prefs.skipFTCCoordinateSystemWarning) return;
        dialog
          .showMessageBox(window, {
            type: "info",
            title: t("main.warnings.alert"),
            message: t("main.coordinateSystem.systemcoreFtcMessage"),
            detail: t("main.coordinateSystem.systemcoreFtcDetail"),
            buttons: [t("main.buttons.ok")],
            checkboxLabel: t("main.buttons.dontShowAgain"),
            icon: WINDOW_ICON
          })
          .then((response) => {
            if (response.checkboxChecked) {
              prefs.skipFTCCoordinateSystemWarning = true;
              jsonfile.writeFileSync(PREFS_FILENAME, prefs);
              sendAllPreferences();
            }
          });
      }
      break;

    case "nt4-akit-detected-warning":
      {
        let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
        if (prefs.skipAkitModeWarning) return;
        dialog
          .showMessageBox(window, {
            type: "info",
            title: t("main.warnings.alert"),
            message: t("hub.live.nt4AkitDetectedTitle"),
            detail: t("hub.live.nt4AkitDetectedContent"),
            buttons: [t("main.buttons.switchToAkit"), t("main.buttons.continue")],
            defaultId: 0,
            cancelId: 1,
            checkboxLabel: t("main.buttons.dontShowAgain"),
            icon: WINDOW_ICON
          })
          .then((response) => {
            if (response.checkboxChecked || response.response === 0) {
              let updatedPrefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
              if (response.checkboxChecked) {
                updatedPrefs.skipAkitModeWarning = true;
              }
              if (response.response === 0) {
                updatedPrefs.liveMode = "nt4-akit";
              }
              jsonfile.writeFileSync(PREFS_FILENAME, updatedPrefs);
              sendAllPreferences();
              if (response.response === 0) {
                sendMessage(window, "start-live", message.data.sourceType);
              }
            }
          });
      }
      break;

    case "nt4-no-fields-warning":
      {
        dialog
          .showMessageBox(window, {
            type: "error",
            title: t("main.warnings.error"),
            message: t("hub.live.nt4NoFieldsTitle"),
            detail: t("hub.live.nt4NoFieldsContent"),
            buttons: [t("main.buttons.switchToStandard"), t("main.buttons.cancel")],
            defaultId: 0,
            cancelId: 1,
            icon: WINDOW_ICON
          })
          .then((response) => {
            if (response.response === 0) {
              let updatedPrefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
              updatedPrefs.liveMode = "nt4";
              jsonfile.writeFileSync(PREFS_FILENAME, updatedPrefs);
              sendAllPreferences();
              sendMessage(window, "start-live", message.data.sourceType);
            }
          });
      }
      break;

    case "live-rlog-start":
      rlogSockets[windowId]?.destroy();
      rlogSockets[windowId] = net.createConnection({
        host: message.data.address,
        port: message.data.port
      });

      rlogSockets[windowId].setTimeout(RLOG_CONNECT_TIMEOUT_MS, () => {
        sendMessage(window, "live-data", { uuid: message.data.uuid, status: false });
      });

      let appendArray = (newArray: Uint8Array) => {
        let fullArray = new Uint8Array(rlogDataArrays[windowId].length + newArray.length);
        fullArray.set(rlogDataArrays[windowId]);
        fullArray.set(newArray, rlogDataArrays[windowId].length);
        rlogDataArrays[windowId] = fullArray;
      };

      rlogDataArrays[windowId] = new Uint8Array();
      rlogSockets[windowId].on("data", (data) => {
        appendArray(data);
        if (rlogSocketTimeouts[windowId] !== null) clearTimeout(rlogSocketTimeouts[windowId]);
        rlogSocketTimeouts[windowId] = setTimeout(() => {
          rlogSockets[windowId]?.destroy();
        }, RLOG_DATA_TIMEOUT_MS);

        while (true) {
          let expectedLength;
          if (rlogDataArrays[windowId].length < 4) {
            break;
          } else {
            expectedLength = new DataView(rlogDataArrays[windowId].buffer).getInt32(0) + 4;
            if (rlogDataArrays[windowId].length < expectedLength) {
              break;
            }
          }

          let singleArray = rlogDataArrays[windowId].slice(4, expectedLength);
          rlogDataArrays[windowId] = rlogDataArrays[windowId].slice(expectedLength);

          if (singleArray.length > 0) {
            let success = sendMessage(window, "live-data", {
              uuid: message.data.uuid,
              success: true,
              raw: new Uint8Array(singleArray)
            });
            if (!success) {
              rlogSockets[windowId]?.destroy();
            }
          }
        }
      });

      rlogSockets[windowId].on("error", () => {
        sendMessage(window, "live-data", { uuid: message.data.uuid, success: false });
      });

      rlogSockets[windowId].on("close", () => {
        sendMessage(window, "live-data", { uuid: message.data.uuid, success: false });
      });
      break;

    case "live-rlog-stop":
      rlogSockets[windowId]?.destroy();
      break;

    case "open-link":
      shell.openExternal(message.data);
      break;

    case "ask-open-sidebar-context-menu":
      const fieldCopyMenu = new Menu();
      fieldCopyMenu.append(
        createMenuItem({
          label: t("menu.sidebar.copyToClipboard", { title: message.data.title }),
          click() {
            clipboard.writeText(message.data.title);
          }
        })
      );
      fieldCopyMenu.append(
        createMenuItem({
          label: t("menu.sidebar.copyToClipboard", { title: message.data.fullTitle }),
          click() {
            clipboard.writeText(message.data.fullTitle);
          }
        })
      );
      const relatedKeys: string[] = message.data.relatedKeys ?? [];
      const relatedIsTreePath: boolean = message.data.relatedIsTreePath ?? false;
      if (relatedKeys.length > 0) {
        fieldCopyMenu.append(createMenuItem({ type: "separator" }));
        if (relatedKeys.length === 1) {
          fieldCopyMenu.append(
            createMenuItem({
              label: t("menu.sidebar.jumpToField", { key: relatedKeys[0] }),
              click() {
                sendMessage(window, "sidebar-jump-to-field", {
                  key: relatedKeys[0],
                  isTreePath: relatedIsTreePath
                });
              }
            })
          );
        } else {
          fieldCopyMenu.append(
            createMenuItem({
              label: t("menu.sidebar.jumpToRelated"),
              submenu: relatedKeys.map((relatedKey) => {
                return {
                  label: relatedKey,
                  click() {
                    sendMessage(window, "sidebar-jump-to-field", {
                      key: relatedKey,
                      isTreePath: relatedIsTreePath
                    });
                  }
                };
              })
            })
          );
        }
        if (message.data.fullKey !== null && message.data.fullKey !== undefined) {
          const allKeys: string[] = [message.data.fullKey, ...relatedKeys];
          fieldCopyMenu.append(
            createMenuItem({
              label: t("menu.sidebar.selectAllRelated", { count: allKeys.length }),
              click() {
                sendMessage(window, "sidebar-select-fields", allKeys);
              }
            })
          );
        }
      }
      if (message.data.childLogKey && message.data.childLogExtension) {
        const extension: string = message.data.childLogExtension;
        let defaultName: string | undefined = undefined;
        if (message.data.logFilename) {
          let pathComponents = (message.data.logFilename as string).split(".");
          if (pathComponents.length > 1) pathComponents.pop();
          defaultName = pathComponents.join(".") + "." + extension;
        }
        fieldCopyMenu.append(createMenuItem({ type: "separator" }));
        fieldCopyMenu.append(
          createMenuItem({
            label: t("menu.sidebar.exportOriginalLog"),
            click() {
              dialog
                .showSaveDialog(window, {
                  title: t("main.logs.exportOriginalTitle"),
                  defaultPath: defaultName,
                  properties: ["createDirectory", "showOverwriteConfirmation", "dontAddToRecent"],
                  filters: [
                    {
                      name: t("main.logs.originalLogFilter", { extension: extension.toUpperCase() }),
                      extensions: [extension]
                    }
                  ]
                })
                .then((response) => {
                  if (!response.canceled && response.filePath) {
                    sendMessage(window, "export-child-log", {
                      key: message.data.childLogKey,
                      path: response.filePath
                    });
                  }
                });
            }
          })
        );
      }
      fieldCopyMenu.popup({
        window: window,
        x: Math.round(message.data.position[0]),
        y: Math.round(message.data.position[1])
      });
      break;

    case "ask-open-tuning-context-menu":
      const tuningMenu = new Menu();
      tuningMenu.append(
        createMenuItem({
          label: t("menu.sidebar.copyTunedValues"),
          enabled: message.data.isTuningMode,
          click() {
            clipboard.writeText(message.data.values);
          }
        })
      );
      tuningMenu.popup({
        window: window,
        x: Math.round(message.data.position[0]),
        y: Math.round(message.data.position[1])
      });
      break;

    case "open-app-menu":
    case "close-app-menu":
      {
        let index: number = message.data.index;
        if (index >= 2) index++; // Account for edit menu
        let appMenu = Menu.getApplicationMenu();
        if (appMenu === null || index >= appMenu.items.length) return;
        let submenu = appMenu.items[index].submenu;
        if (submenu === undefined) return;
        if (message.name === "open-app-menu") {
          const rect: ButtonRect = message.data.rect;
          const isRtl: boolean = message.data.isRtl;
          submenu.popup({
            window: window,
            x: Math.round(isRtl ? rect.x + rect.width : rect.x),
            y: Math.ceil(rect.y + rect.height)
          });
        } else {
          submenu.closePopup(window);
        }
      }
      break;

    case "ask-playback-options":
      const playbackOptionsMenu = new Menu();
      Array(0.25, 0.5, 1, 1.5, 2, 4, 8).forEach((value) => {
        playbackOptionsMenu.append(
          createMenuItem({
            label: value.toLocaleString(lang, { style: "percent" }),
            type: "checkbox",
            checked: value === message.data.speed,
            click() {
              sendMessage(window, "set-playback-options", { speed: value, looping: message.data.looping });
            }
          })
        );
      });
      playbackOptionsMenu.append(
        createMenuItem({
          type: "separator"
        })
      );
      playbackOptionsMenu.append(
        createMenuItem({
          label: t("menu.view.loopVisible"),
          type: "checkbox",
          checked: message.data.looping,
          click() {
            sendMessage(window, "set-playback-options", { speed: message.data.speed, looping: !message.data.looping });
          }
        })
      );
      const rect: ButtonRect = message.data.rect;
      playbackOptionsMenu.popup({
        window: window,
        x: Math.round(message.data.isRtl ? rect.x : rect.x + rect.width),
        y: Math.round(rect.y)
      });
      break;

    case "ask-new-tab":
      newTabPopup(window, message.data);
      break;

    case "source-list-type-prompt":
      {
        let uuid: string = message.data.uuid;
        let config: SourceListConfig = message.data.config;
        let state: SourceListItemState = message.data.state;
        let parentKey: string | undefined = message.data.parentKey;
        let rect: ButtonRect = message.data.rect;
        const menu = new Menu();

        let respond = () => {
          sendMessage(window, "source-list-type-response", {
            uuid: uuid,
            state: state
          });
        };

        // Make color icon
        let getIcon = (value: string): Electron.NativeImage | undefined => {
          if (!value.startsWith("#")) {
            return undefined;
          }

          // Make icon with color
          const size = 15;
          const color = hex.rgb(ensureThemeContrast(value, nativeTheme.shouldUseDarkColors));
          const buf = Buffer.alloc(size * size * 4);
          for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
              const idx = (y * size + x) * 4;
              // Bitmaps are in BGR format, so reverse the directions
              buf[idx + 0] = color[2];
              buf[idx + 1] = color[1];
              buf[idx + 2] = color[0];
              buf[idx + 3] = 255;
            }
          }
          return nativeImage.createFromBitmap(buf, { height: size, width: size });
        };

        let prefix = getSourceListPrefix(config.title);

        // Add options
        let currentTypeConfig = config.types.find((typeConfig) => typeConfig.key === state.type)!;
        if (currentTypeConfig.options.length === 1) {
          let optionConfig = currentTypeConfig.options[0];
          optionConfig.values.forEach((valueKey, index) => {
            menu.append(
              createMenuItem({
                label:
                  optionConfig.titles && optionConfig.titles[index]
                    ? optionConfig.titles[index]!
                    : tValue(prefix, currentTypeConfig.key, optionConfig.key, valueKey),
                type: "checkbox",
                checked: valueKey === state.options[optionConfig.key],
                icon: getIcon(valueKey),
                click() {
                  state.options[optionConfig.key] = valueKey;
                  respond();
                }
              })
            );
          });
        } else {
          currentTypeConfig.options.forEach((optionConfig) => {
            menu.append(
              createMenuItem({
                label: tOption(prefix, currentTypeConfig.key, optionConfig.key),
                submenu: optionConfig.values.map((valueKey, index) => {
                  return {
                    label:
                      optionConfig.titles && optionConfig.titles[index]
                        ? optionConfig.titles[index]!
                        : tValue(prefix, currentTypeConfig.key, optionConfig.key, valueKey),
                    type: "checkbox",
                    checked: valueKey === state.options[optionConfig.key],
                    icon: getIcon(valueKey),
                    click() {
                      state.options[optionConfig.key] = valueKey;
                      respond();
                    }
                  };
                })
              })
            );
          });
        }

        // Add type options
        let validTypes = config.types.filter(
          (typeConfig) =>
            typeConfig.sourceTypes.includes(state.logType) &&
            (currentTypeConfig.childOf === undefined
              ? typeConfig.childOf === undefined
              : isChildOf(typeConfig, parentKey))
        );
        if (validTypes.length > 1) {
          if (menu.items.length > 0) {
            menu.append(
              createMenuItem({
                type: "separator"
              })
            );
          }
          validTypes.forEach((typeConfig) => {
            let current = state.type === typeConfig.key;
            let optionConfig = current
              ? undefined
              : typeConfig.options.find((optionConfig) => optionConfig.key === typeConfig.initialSelectionOption);
            menu.append(
              createMenuItem({
                label: typeConfig.title ?? tType(prefix, typeConfig.key),
                type: current ? "checkbox" : optionConfig !== undefined ? "submenu" : "normal",
                checked: current,
                submenu:
                  optionConfig === undefined
                    ? undefined
                    : optionConfig.values.map((valueKey, index) => {
                        return {
                          label:
                            optionConfig.titles && optionConfig.titles[index]
                              ? optionConfig.titles[index]!
                              : tValue(prefix, typeConfig.key, optionConfig.key, valueKey),
                          icon: getIcon(valueKey),
                          click() {
                            state.type = typeConfig.key;
                            let newOptions: { [key: string]: string } = {};
                            typeConfig.options.forEach((optionConfig) => {
                              if (
                                optionConfig.key in state.options &&
                                optionConfig.values.includes(state.options[optionConfig.key])
                              ) {
                                newOptions[optionConfig.key] = state.options[optionConfig.key];
                              } else {
                                newOptions[optionConfig.key] = optionConfig.values[0];
                              }
                            });
                            state.options = newOptions;
                            state.options[typeConfig.initialSelectionOption!] = valueKey;
                            respond();
                          }
                        };
                      }),
                click:
                  optionConfig !== undefined
                    ? undefined
                    : () => {
                        state.type = typeConfig.key;
                        let newOptions: { [key: string]: string } = {};
                        typeConfig.options.forEach((optionConfig) => {
                          if (
                            optionConfig.key in state.options &&
                            optionConfig.values.includes(state.options[optionConfig.key])
                          ) {
                            newOptions[optionConfig.key] = state.options[optionConfig.key];
                          } else {
                            newOptions[optionConfig.key] = optionConfig.values[0];
                          }
                        });
                        state.options = newOptions;
                        respond();
                      }
              })
            );
          });
        }

        let canShowInSidebar: boolean = message.data.canShowInSidebar ?? false;
        let relatedReplaceKeys: string[] = message.data.relatedReplaceKeys ?? [];
        let relatedAddKeys: string[] = message.data.relatedAddKeys ?? [];
        if (canShowInSidebar || relatedReplaceKeys.length > 0 || relatedAddKeys.length > 0) {
          if (menu.items.length > 0) {
            menu.append(
              createMenuItem({
                type: "separator"
              })
            );
          }
          if (canShowInSidebar) {
            menu.append(
              createMenuItem({
                label: t("menu.sourceList.showInSidebar"),
                click() {
                  sendMessage(window, "sidebar-jump-to-field", {
                    key: state.logKey,
                    isTreePath: false
                  });
                }
              })
            );
          }
          let respondRelated = (action: "replace" | "add", keys: string[]) => {
            sendMessage(window, "source-list-related-response", {
              uuid: uuid,
              action: action,
              keys: keys
            });
          };
          if (relatedReplaceKeys.length === 1) {
            menu.append(
              createMenuItem({
                label: t("menu.sourceList.replaceWithField", { key: relatedReplaceKeys[0] }),
                click() {
                  respondRelated("replace", [relatedReplaceKeys[0]]);
                }
              })
            );
          } else if (relatedReplaceKeys.length > 1) {
            menu.append(
              createMenuItem({
                label: t("menu.sourceList.replaceWithRelated"),
                submenu: relatedReplaceKeys.map((key) => {
                  return {
                    label: key,
                    click() {
                      respondRelated("replace", [key]);
                    }
                  };
                })
              })
            );
          }
          if (relatedAddKeys.length === 1) {
            menu.append(
              createMenuItem({
                label: t("menu.sourceList.addField", { key: relatedAddKeys[0] }),
                click() {
                  respondRelated("add", [relatedAddKeys[0]]);
                }
              })
            );
          } else if (relatedAddKeys.length > 1) {
            menu.append(
              createMenuItem({
                label: t("menu.sourceList.addRelated"),
                submenu: [
                  {
                    label: t("menu.sourceList.addAllRelated", { count: relatedAddKeys.length }),
                    click() {
                      respondRelated("add", relatedAddKeys);
                    }
                  },
                  { type: "separator" },
                  ...relatedAddKeys.map((key) => {
                    return {
                      label: key,
                      click() {
                        respondRelated("add", [key]);
                      }
                    };
                  })
                ]
              })
            );
          }
        }

        if (menu.items.length === 0) {
          menu.append(
            createMenuItem({
              label: t("menu.help.noOptions"),
              enabled: false
            })
          );
        }

        menu.append(
          createMenuItem({
            type: "separator"
          })
        );
        menu.append(
          createMenuItem({
            label: t("menu.help.heading"),
            click() {
              openSourceListHelp(window, config);
            }
          })
        );
        menu.popup({
          window: window,
          x: Math.round(message.data.isRtl ? rect.x : rect.x + rect.width),
          y: Math.round(rect.y)
        });
      }
      break;

    case "console-field-prompt":
      {
        let uuid: string = message.data.uuid;
        let key: string = message.data.key;
        let canShowInSidebar: boolean = message.data.canShowInSidebar ?? false;
        let relatedReplaceKeys: string[] = message.data.relatedReplaceKeys ?? [];
        let position: [number, number] = message.data.position;
        const menu = new Menu();

        if (canShowInSidebar) {
          menu.append(
            createMenuItem({
              label: t("menu.sourceList.showInSidebar"),
              click() {
                sendMessage(window, "sidebar-jump-to-field", {
                  key: key,
                  isTreePath: false
                });
              }
            })
          );
        }
        let respond = (newKey: string) => {
          sendMessage(window, "console-field-response", {
            uuid: uuid,
            key: newKey
          });
        };
        if (relatedReplaceKeys.length === 1) {
          menu.append(
            createMenuItem({
              label: t("menu.sourceList.replaceWithField", { key: relatedReplaceKeys[0] }),
              click() {
                respond(relatedReplaceKeys[0]);
              }
            })
          );
        } else if (relatedReplaceKeys.length > 1) {
          menu.append(
            createMenuItem({
              label: t("menu.sourceList.replaceWithRelated"),
              submenu: relatedReplaceKeys.map((relatedKey) => {
                return {
                  label: relatedKey,
                  click() {
                    respond(relatedKey);
                  }
                };
              })
            })
          );
        }
        if (menu.items.length === 0) {
          menu.append(
            createMenuItem({
              label: t("menu.help.noOptions"),
              enabled: false
            })
          );
        }
        menu.popup({
          window: window,
          x: Math.round(position[0]),
          y: Math.round(position[1])
        });
      }
      break;

    case "source-list-clear-prompt":
      {
        const clearMenu = new Menu();
        clearMenu.append(
          createMenuItem({
            label: t("menu.sidebar.clearAll"),
            click() {
              sendMessage(window, "source-list-clear-response", {
                uuid: message.data.uuid
              });
            }
          })
        );
        const rect: ButtonRect = message.data.rect;
        clearMenu.popup({
          window: window,
          x: Math.round(message.data.isRtl ? rect.x : rect.x + rect.width),
          y: Math.round(rect.y)
        });
      }
      break;

    case "source-list-help":
      openSourceListHelp(window, message.data);
      break;

    case "ask-edit-axis":
      {
        let legend: string = message.data.legend;
        const editAxisMenu = new Menu();

        if (legend === "discrete") {
          let showRobotMode: boolean = message.data.showRobotMode;
          // Discrete controls
          editAxisMenu.append(
            createMenuItem({
              label: t("menu.view.showRobotMode"),
              type: "checkbox",
              checked: showRobotMode,
              click() {
                sendMessage(window, "set-robot-mode-visible", { showRobotMode: !showRobotMode });
              }
            })
          );
        } else {
          // Left and right controls
          let lockedRange: [number, number] | null = message.data.lockedRange;
          let autoUnitGroup: string | "none" | "inconsistent" = message.data.autoUnitGroup;
          let autoUnitSelected: string | null = message.data.autoUnitSelected;
          let autoUnitDefault: string | null = message.data.autoUnitDefault;
          let unitConversion: Units.UIUnitOptions = message.data.unitConversion;
          let filter: LineGraphFilter = message.data.filter;

          editAxisMenu.append(
            createMenuItem({
              label: t("menu.lineGraph.lockAxis"),
              type: "checkbox",
              checked: lockedRange !== null,
              click() {
                sendMessage(window, "edit-axis", {
                  legend: legend,
                  lockedRange: lockedRange === null ? [null, null] : null,
                  unitConversion: unitConversion,
                  filter: filter
                });
              }
            })
          );
          editAxisMenu.append(
            createMenuItem({
              label: t("menu.lineGraph.editRange"),
              enabled: lockedRange !== null,
              click() {
                createEditRangeWindow(window, lockedRange as [number, number], (newLockedRange) => {
                  sendMessage(window, "edit-axis", {
                    legend: legend,
                    lockedRange: newLockedRange,
                    unitConversion: unitConversion,
                    filter: filter
                  });
                });
              }
            })
          );
          editAxisMenu.append(
            createMenuItem({
              type: "separator"
            })
          );
          switch (autoUnitGroup) {
            case "none":
              editAxisMenu.append(
                createMenuItem({
                  label: t("menu.lineGraph.noUnitMetadata"),
                  enabled: false
                })
              );
              break;

            case "inconsistent":
              editAxisMenu.append(
                createMenuItem({
                  label: t("menu.lineGraph.inconsistentUnits"),
                  enabled: false
                })
              );
              break;

            default:
              Object.keys(Units.UNIT_GROUPS[autoUnitGroup]).forEach((unit) => {
                editAxisMenu.append(
                  createMenuItem({
                    label:
                      unit === autoUnitDefault
                        ? t("units.defaultLabel", { unit: t(`units.names.${unit}`) })
                        : t(`units.names.${unit}`),
                    type: "checkbox",
                    checked: autoUnitSelected === unit,
                    click() {
                      unitConversion.autoTarget = unit;
                      unitConversion.preset = null;
                      sendMessage(window, "edit-axis", {
                        legend: legend,
                        lockedRange: lockedRange,
                        unitConversion: unitConversion,
                        filter: filter
                      });
                    }
                  })
                );
              });
              break;
          }
          let updateRecents = (newUnitConversion: Units.UnitConversionPreset) => {
            let newUnitConversionStr = JSON.stringify(newUnitConversion);
            if (newUnitConversionStr !== JSON.stringify(Units.NoopUnitConversion)) {
              let recentUnits: Units.UnitConversionPreset[] = fs.existsSync(RECENT_UNITS_FILENAME)
                ? jsonfile.readFileSync(RECENT_UNITS_FILENAME)
                : [];
              recentUnits = recentUnits.filter((x) => JSON.stringify(x) !== newUnitConversionStr);
              recentUnits.splice(0, 0, newUnitConversion);
              while (recentUnits.length > Units.MAX_RECENT_UNITS) {
                recentUnits.pop();
              }
              jsonfile.writeFileSync(RECENT_UNITS_FILENAME, recentUnits);
            }
          };
          let recentUnits: Units.UnitConversionPreset[] = fs.existsSync(RECENT_UNITS_FILENAME)
            ? jsonfile.readFileSync(RECENT_UNITS_FILENAME)
            : [];
          editAxisMenu.append(
            createMenuItem({
              label: t("menu.lineGraph.manualUnits"),
              type: "submenu",
              submenu: [
                {
                  label: t("menu.lineGraph.editConversion"),
                  click() {
                    createUnitConversionWindow(
                      window,
                      unitConversion.preset ?? Units.NoopUnitConversion,
                      (newPreset) => {
                        if (newPreset === null) return;
                        unitConversion.autoTarget = null;
                        unitConversion.preset = newPreset;
                        sendMessage(window, "edit-axis", {
                          legend: legend,
                          lockedRange: lockedRange,
                          unitConversion: unitConversion,
                          filter: filter
                        });
                        updateRecents(newPreset);
                      }
                    );
                  }
                },
                {
                  label: t("menu.file.recentPresets"),
                  type: "submenu",
                  enabled: recentUnits.length > 0,
                  submenu: recentUnits.map((preset) => {
                    let label = "";
                    if (preset.from !== undefined && preset.to !== undefined) {
                      let fromName = t("units.names." + preset.from);
                      let toName = t("units.names." + preset.to);
                      let fromToText = t("units.presetFormatting.fromTo", { from: fromName, to: toName });
                      if (preset.factor !== 1) {
                        let factorText = t("units.presetFormatting.factor", { factor: preset.factor });
                        label = t("units.presetFormatting.both", { fromTo: fromToText, factor: factorText });
                      } else {
                        label = fromToText;
                      }
                    } else if (preset.factor !== 1) {
                      label = t("units.presetFormatting.factor", { factor: preset.factor });
                    }
                    return {
                      label: label,
                      click() {
                        unitConversion.autoTarget = null;
                        unitConversion.preset = preset;
                        sendMessage(window, "edit-axis", {
                          legend: legend,
                          lockedRange: lockedRange,
                          unitConversion: unitConversion,
                          filter: filter
                        });
                        updateRecents(preset);
                      }
                    };
                  })
                },
                {
                  type: "separator"
                },
                {
                  label: t("menu.lineGraph.disableAutoUnits"),
                  type: "checkbox",
                  checked: unitConversion.preset !== null,
                  click() {
                    unitConversion.autoTarget = null;
                    if (unitConversion.preset === null) {
                      unitConversion.preset = Units.NoopUnitConversion;
                    } else {
                      unitConversion.preset = null;
                    }
                    sendMessage(window, "edit-axis", {
                      legend: legend,
                      lockedRange: lockedRange,
                      unitConversion: unitConversion,
                      filter: filter
                    });
                  }
                },
                {
                  label: t("menu.lineGraph.resetUnits"),
                  enabled:
                    unitConversion.preset !== null &&
                    JSON.stringify(unitConversion.preset) !== JSON.stringify(Units.NoopUnitConversion),
                  click() {
                    unitConversion.autoTarget = null;
                    unitConversion.preset = Units.NoopUnitConversion;
                    sendMessage(window, "edit-axis", {
                      legend: legend,
                      lockedRange: lockedRange,
                      unitConversion: unitConversion,
                      filter: filter
                    });
                  }
                }
              ]
            })
          );
          editAxisMenu.append(
            createMenuItem({
              type: "separator"
            })
          );
          editAxisMenu.append(
            createMenuItem({
              label: t("menu.lineGraph.differentiate"),
              type: "checkbox",
              checked: filter === LineGraphFilter.Differentiate,
              click() {
                sendMessage(window, "edit-axis", {
                  legend: legend,
                  lockedRange: lockedRange,
                  unitConversion: unitConversion,
                  filter:
                    filter === LineGraphFilter.Differentiate ? LineGraphFilter.None : LineGraphFilter.Differentiate
                });
              }
            })
          );
          editAxisMenu.append(
            createMenuItem({
              label: t("menu.lineGraph.integrate"),
              type: "checkbox",
              checked: filter === LineGraphFilter.Integrate,
              click() {
                sendMessage(window, "edit-axis", {
                  legend: legend,
                  lockedRange: lockedRange,
                  unitConversion: unitConversion,
                  filter: filter === LineGraphFilter.Integrate ? LineGraphFilter.None : LineGraphFilter.Integrate
                });
              }
            })
          );
          editAxisMenu.append(
            createMenuItem({
              type: "separator"
            })
          );
        }

        // Always include help and clear buttons
        editAxisMenu.append(
          createMenuItem({
            label: t("menu.help.heading"),
            click() {
              openSourceListHelp(window, message.data.config);
            }
          })
        );
        editAxisMenu.append(
          createMenuItem({
            label: t("menu.sidebar.clearAll"),
            click() {
              sendMessage(window, "clear-axis", legend);
            }
          })
        );
        const rect: ButtonRect = message.data.rect;
        editAxisMenu.popup({
          window: window,
          x: Math.round(message.data.isRtl ? rect.x : rect.x + rect.width),
          y: Math.round(rect.y)
        });
      }
      break;

    case "ask-rename-tab":
      const renameTabMenu = new Menu();
      renameTabMenu.append(
        createMenuItem({
          label: t("menu.tabs.renameTab"),
          click() {
            createRenameTabWindow(window, message.data.name, (newName) => {
              sendMessage(window, "rename-tab", {
                index: message.data.index,
                name: newName
              });
            });
          }
        })
      );
      renameTabMenu.popup({
        window: window
      });
      break;

    case "create-satellite":
      createSatellite({ parentWindow: window, uuid: message.data.uuid, type: message.data.type });
      break;

    case "update-satellite":
      let satelliteUUID = message.data.uuid;
      let command = message.data.command;
      let title = message.data.title;
      if (satelliteUUID in satelliteWindows) {
        satelliteWindows[satelliteUUID].forEach((satellite) => {
          if (satellite.isVisible()) {
            sendMessage(satellite, "render", { command: command, title: title });
          }
        });
      }
      break;

    case "ask-3d-camera":
      select3DCameraPopup(
        window,
        message.data.position,
        message.data.options,
        message.data.selectedIndex,
        message.data.fov,
        message.data.isFTC
      );
      break;

    case "ask-2d-camera":
      select2DCameraPopup(window, message.data.position, message.data.selectedIndex);
      break;

    case "export-console":
      dialog
        .showSaveDialog(window, {
          title: t("main.logs.exportConsoleTitle"),
          defaultPath: t("main.logs.exportConsoleFilename", { date: formatDate() }),
          properties: ["createDirectory", "showOverwriteConfirmation", "dontAddToRecent"],
          filters: [{ name: t("main.logs.textFilter"), extensions: ["txt"] }]
        })
        .then((response) => {
          if (!response.canceled) {
            fs.writeFile(response.filePath!, message.data, (err) => {
              if (err) throw err;
            });
          }
        });
      break;

    case "prompt-export":
      if (message.data.incompleteWarning) {
        dialog
          .showMessageBox(window, {
            type: "info",
            title: t("main.warnings.warning"),
            message: t("main.warnings.incompleteExport"),
            detail: t("main.warnings.incompleteExportDetail"),
            buttons: [t("main.buttons.continue"), t("main.buttons.cancel")],
            icon: WINDOW_ICON
          })
          .then((value) => {
            if (value.response === 0) {
              createExportWindow(window, message.data.path);
            } else {
              sendMessage(window, "cancel-export");
            }
          });
      } else {
        createExportWindow(window, message.data.path);
      }
      break;

    case "write-export":
      fs.writeFile(message.data.path, message.data.content, (err) => {
        if (err) throw err;
        else {
          sendMessage(window, "finish-export");
        }
      });
      break;

    case "set-exporting":
      if (message.data) {
        hubExportingIds.add(window.id);
      } else {
        hubExportingIds.delete(window.id);
      }
      break;

    case "select-video":
      VideoProcessor.prepare(
        window,
        message.data.uuid,
        message.data.source,
        message.data.matchInfo,
        message.data.menuCoordinates,
        (data) => sendMessage(window, "video-data", data)
      );
      break;

    case "update-touch-bar-slider":
      if (window.id in hubTouchBarSliders) {
        let slider = hubTouchBarSliders[window.id];
        slider.value = Math.round(message.data * slider.maxValue);
      }
      break;

    case "open-xr":
      XRControls.open(message.data, window);
      break;

    case "confirm-xr-close":
      {
        dialog
          .showMessageBox(window, {
            type: "question",
            title: t("main.warnings.alert"),
            message: t("main.xr.stopServerQuery"),
            detail: t("main.xr.stopServerTabDetail"),
            buttons: [t("main.buttons.dontClose"), t("main.buttons.close")],
            defaultId: 1,
            icon: WINDOW_ICON
          })
          .then((response) => {
            if (response.response === 1) {
              sendMessage(window, "close-tab", true);
              XRControls.close();
            }
          });
      }
      break;

    case "update-xr-command":
      XRServer.setHubCommand(message.data);
      break;

    default:
      console.warn("Unknown message from hub renderer process", message);
      break;
  }
}

// Send live RLOG heartbeats
setInterval(() => {
  Object.values(rlogSockets).forEach((socket) => {
    socket.write(RLOG_HEARTBEAT_DATA);
  });
}, RLOG_HEARTBEAT_DELAY_MS);

/** Shows a popup to create a new tab on a hub window. */
function newTabPopup(window: BrowserWindow, rect: ButtonRect & { isRtl?: boolean }) {
  if (!hubWindows.includes(window)) return;
  const newTabMenu = new Menu();
  getAllTabTypes()
    .slice(1)
    .forEach((tabType) => {
      newTabMenu.append(
        createMenuItem({
          label: getTabIcon(tabType) + " " + getDefaultTabTitle(tabType),
          accelerator: getTabAccelerator(tabType),
          click() {
            sendMessage(window, "new-tab", tabType);
          }
        })
      );
    });
  newTabMenu.popup({
    window: window,
    x: Math.round(rect.isRtl ? rect.x : rect.x + rect.width),
    y: Math.round(rect.y)
  });
}

function select3DCameraPopup(
  window: BrowserWindow,
  position: [number, number],
  options: string[],
  selectedIndex: number,
  fov: number,
  isFTC: boolean
) {
  const cameraMenu = new Menu();
  cameraMenu.append(
    createMenuItem({
      label: t("menu.field3d.orbitField"),
      type: "checkbox",
      checked: selectedIndex === -1,
      click() {
        sendMessage(window, "set-3d-camera", -1);
      }
    })
  );
  cameraMenu.append(
    createMenuItem({
      label: t("menu.field3d.orbitRobot"),
      type: "checkbox",
      checked: selectedIndex === -2,
      click() {
        sendMessage(window, "set-3d-camera", -2);
      }
    })
  );
  cameraMenu.append(
    createMenuItem({
      label: isFTC ? t("menu.field3d.driverView") : t("menu.field3d.driverStation"),
      submenu: isFTC
        ? [
            {
              label: t("menu.field3d.blueLeft"),
              type: "checkbox",
              checked: selectedIndex === -4,
              click() {
                sendMessage(window, "set-3d-camera", -4);
              }
            },
            {
              label: t("menu.field3d.blueRight"),
              type: "checkbox",
              checked: selectedIndex === -5,
              click() {
                sendMessage(window, "set-3d-camera", -5);
              }
            },
            {
              label: t("menu.field3d.redLeft"),
              type: "checkbox",
              checked: selectedIndex === -6,
              click() {
                sendMessage(window, "set-3d-camera", -6);
              }
            },
            {
              label: t("menu.field3d.redRight"),
              type: "checkbox",
              checked: selectedIndex === -7,
              click() {
                sendMessage(window, "set-3d-camera", -7);
              }
            }
          ]
        : [
            {
              label: t("menu.field3d.auto"),
              type: "checkbox",
              checked: selectedIndex === -3,
              click() {
                sendMessage(window, "set-3d-camera", -3);
              }
            },
            {
              label: t("menu.field3d.blue1"),
              type: "checkbox",
              checked: selectedIndex === -4,
              click() {
                sendMessage(window, "set-3d-camera", -4);
              }
            },
            {
              label: t("menu.field3d.blue2"),
              type: "checkbox",
              checked: selectedIndex === -5,
              click() {
                sendMessage(window, "set-3d-camera", -5);
              }
            },
            {
              label: t("menu.field3d.blue3"),
              type: "checkbox",
              checked: selectedIndex === -6,
              click() {
                sendMessage(window, "set-3d-camera", -6);
              }
            },
            {
              label: t("menu.field3d.red1"),
              type: "checkbox",
              checked: selectedIndex === -7,
              click() {
                sendMessage(window, "set-3d-camera", -7);
              }
            },
            {
              label: t("menu.field3d.red2"),
              type: "checkbox",
              checked: selectedIndex === -8,
              click() {
                sendMessage(window, "set-3d-camera", -8);
              }
            },
            {
              label: t("menu.field3d.red3"),
              type: "checkbox",
              checked: selectedIndex === -9,
              click() {
                sendMessage(window, "set-3d-camera", -9);
              }
            }
          ]
    })
  );
  cameraMenu.append(
    createMenuItem({
      label: t("menu.field3d.setFov"),
      click() {
        createEditFovWindow(window, fov, (newFov) => {
          sendMessage(window, "edit-fov", newFov);
        });
      }
    })
  );
  if (options.length > 0) {
    cameraMenu.append(
      createMenuItem({
        type: "separator"
      })
    );
  }
  options.forEach((option, index) => {
    cameraMenu.append(
      createMenuItem({
        label: option,
        type: "checkbox",
        checked: index === selectedIndex,
        click() {
          sendMessage(window, "set-3d-camera", index);
        }
      })
    );
  });
  cameraMenu.popup({
    window: window,
    x: Math.round(position[0]),
    y: Math.round(position[1])
  });
}

function select2DCameraPopup(window: BrowserWindow, position: [number, number], selectedIndex: Field2dCameraMode) {
  const cameraMenu = new Menu();
  cameraMenu.append(
    createMenuItem({
      label: t("menu.field2d.unlocked"),
      type: "checkbox",
      checked: selectedIndex === Field2dCameraMode.Unlocked,
      click() {
        sendMessage(window, "set-2d-camera", Field2dCameraMode.Unlocked);
      }
    })
  );
  cameraMenu.append(
    createMenuItem({
      label: t("menu.field2d.lockedRobot"),
      type: "checkbox",
      checked: selectedIndex === Field2dCameraMode.Robot,
      click() {
        sendMessage(window, "set-2d-camera", Field2dCameraMode.Robot);
      }
    })
  );
  cameraMenu.append(
    createMenuItem({
      label: t("menu.field2d.lockedRobotRotation"),
      type: "checkbox",
      checked: selectedIndex === Field2dCameraMode.RobotAndRotation,
      click() {
        sendMessage(window, "set-2d-camera", Field2dCameraMode.RobotAndRotation);
      }
    })
  );
  cameraMenu.popup({
    window: window,
    x: Math.round(position[0]),
    y: Math.round(position[1])
  });
}

/**
 * Process a message from a download window.
 * @param message The received message
 */
function handleDownloadMessage(message: NamedMessage) {
  if (!downloadWindow) return;
  if (downloadWindow.isDestroyed()) return;

  switch (message.name) {
    case "start":
      downloadDevice = "systemcore";
      downloadAuthFailedOnce = false;
      downloadAddress = message.data.address;
      downloadPath = message.data.path;
      if (!downloadPath.endsWith("/")) downloadPath += "/";
      downloadStart();
      break;

    case "close":
      downloadWindow.destroy();
      downloadStop();
      break;

    case "save":
      downloadSave(message.data);
      break;
  }
}

/** Starts a new SSH connection. */
function downloadStart() {
  if (downloadRetryTimeout) clearTimeout(downloadRetryTimeout);
  if (downloadRefreshInterval) clearInterval(downloadRefreshInterval);
  downloadClient?.end();
  downloadFileSizeCache = {};
  downloadClient = new Client()
    .once("ready", () => {
      // Successful SSH connection
      downloadAuthFailedOnce = false;
      downloadClient?.sftp((error, sftp) => {
        if (error) {
          // Failed to start SFTP
          downloadError(error.message);
        } else {
          // Successful SFTP connection
          let readFiles = () => {
            sftp.readdir(downloadPath, async (error, list) => {
              if (error) {
                // Failed to read directory (not found?)
                downloadError(error.message);
              } else {
                // Return list of files and folders
                const filesAndFolders = list.filter(
                  (file) =>
                    !file.filename.startsWith(".") &&
                    ((file.attrs as Stats).isDirectory() ||
                      file.filename.endsWith(".rlog") ||
                      file.filename.endsWith(".wpilog") ||
                      file.filename.endsWith(".wpilogxz") ||
                      file.filename.endsWith(".revlog") ||
                      file.filename.endsWith(".hoot"))
                );
                const listData: { name: string; size: number; isFolder: boolean }[] = [];
                for (const file of filesAndFolders) {
                  if ((file.attrs as Stats).isDirectory()) {
                    let totalSize = 0;
                    try {
                      const subFiles = await new Promise<FileEntry[] | undefined>((resolve) => {
                        sftp.readdir(downloadPath + file.filename, (err, subList) => {
                          if (err) resolve(undefined);
                          else resolve(subList);
                        });
                      });
                      if (subFiles) {
                        subFiles.forEach((subFile) => {
                          if (!(subFile.attrs as Stats).isDirectory() && !subFile.filename.startsWith(".")) {
                            totalSize += subFile.attrs.size;
                          }
                        });
                      }
                    } catch (e) {}
                    listData.push({ name: file.filename, size: totalSize, isFolder: true });
                  } else {
                    listData.push({ name: file.filename, size: file.attrs.size, isFolder: false });
                  }
                }

                if (downloadWindow && !downloadWindow.isDestroyed()) {
                  sendMessage(downloadWindow, "set-list", listData);
                }

                // Save cache of file sizes
                listData.forEach((file) => {
                  downloadFileSizeCache[file.name] = file.size;
                });
              }
            });
          };

          // Start periodic read
          downloadRefreshInterval = setInterval(readFiles, DOWNLOAD_REFRESH_INTERVAL_MS);
          readFiles();
        }
      });
    })
    .on("error", (error) => {
      // Failed SSH connection
      downloadDevice = downloadDevice === "systemcore" ? "roborio" : "systemcore";
      if (downloadAuthFailedOnce) {
        downloadAuthFailedOnce = false;
        downloadError(error.message);
      } else {
        downloadAuthFailedOnce = true;
        if (downloadRefreshInterval) clearInterval(downloadRefreshInterval);
        downloadStart();
      }
    })
    .connect({
      // Start connection
      host: downloadAddress,
      port: 22,
      forceIPv4: true,
      readyTimeout: DOWNLOAD_CONNECT_TIMEOUT_MS,
      username: downloadDevice === "systemcore" ? DOWNLOAD_SYSTEMCORE_USERNAME : DOWNLOAD_ROBORIO_USERNAME,
      password: downloadDevice === "systemcore" ? DOWNLOAD_SYSTEMCORE_PASSWORD : DOWNLOAD_ROBORIO_PASSWORD
    });
}

/** Closes the FTP connection. */
function downloadStop() {
  downloadClient?.end();
  downloadDevice = "systemcore";
  downloadAuthFailedOnce = false;
  if (downloadRetryTimeout) clearTimeout(downloadRetryTimeout);
  if (downloadRefreshInterval) clearInterval(downloadRefreshInterval);
}

/** Problem connecting or reading data, restart after a delay. */
function downloadError(errorMessage: string) {
  if (!downloadWindow) return;
  downloadDevice = "systemcore";
  downloadAuthFailedOnce = false;
  sendMessage(downloadWindow, "show-error", errorMessage);
  if (downloadRefreshInterval) clearInterval(downloadRefreshInterval);
  downloadRetryTimeout = setTimeout(downloadStart, DOWNLOAD_RETRY_DELAY_MS);
}

/** Guides the user through saving a set of files. */
function downloadSave(files: string[]) {
  if (!downloadWindow) return;
  let selectPromise;
  let firstExtension = path.extname(files[0]);
  if (files.length > 1 || firstExtension === "") {
    selectPromise = dialog.showOpenDialog(downloadWindow, {
      title: t("main.logs.downloadFolderTitle"),
      buttonLabel: t("main.buttons.save"),
      properties: ["openDirectory", "createDirectory", "dontAddToRecent"]
    });
  } else {
    let extension = firstExtension.slice(1);
    let name = "";
    switch (extension) {
      case "wpilog":
        name = t("main.logs.extensionWpilog");
        break;
      case "wpilogxz":
        name = t("main.logs.extensionWpilogxz");
        break;
      case "rlog":
        name = t("main.logs.extensionRlog");
        break;
      case "hoot":
        name = t("main.logs.extensionHoot");
        break;
      case "revlog":
        name = t("main.logs.extensionRevlog");
        break;
    }
    selectPromise = dialog.showSaveDialog(downloadWindow, {
      title: t("main.logs.downloadFileTitle"),
      defaultPath: files[0],
      properties: ["createDirectory", "showOverwriteConfirmation", "dontAddToRecent"],
      filters: [{ name: name, extensions: [extension] }]
    });
  }

  // Handle selected save location
  selectPromise.then((response) => {
    if (response.canceled) return;
    let savePath: string = "";
    if (files.length > 1 || firstExtension === "") {
      savePath = (response as Electron.OpenDialogReturnValue).filePaths[0];
    } else {
      savePath = (response as Electron.SaveDialogReturnValue).filePath as string;
    }
    if (savePath !== "") {
      // Start saving
      downloadClient?.sftp(async (error, sftp) => {
        if (error) {
          downloadError(error.message);
        } else {
          if (downloadWindow) sendMessage(downloadWindow, "set-progress", 0);
          if (files.length === 1 && firstExtension !== "") {
            // Single file
            sftp.fastGet(
              downloadPath + files[0],
              savePath,
              {
                step: (sizeTransferred, _, sizeTotal) => {
                  if (!downloadWindow) return;
                  sendMessage(downloadWindow, "set-progress", { current: sizeTransferred, total: sizeTotal });
                }
              },
              (error) => {
                if (error) {
                  downloadError(error.message);
                } else {
                  if (!downloadWindow) return;
                  sendMessage(downloadWindow, "set-progress", 1);

                  // Ask if the log should be opened
                  dialog
                    .showMessageBox(downloadWindow, {
                      type: "question",
                      message: t("main.logs.openQuery"),
                      detail: t("main.logs.openDetail", { name: path.basename(savePath) }),
                      icon: WINDOW_ICON,
                      buttons: [t("main.buttons.open"), t("main.buttons.skip")],
                      defaultId: 0
                    })
                    .then((result) => {
                      if (result.response === 0) {
                        downloadWindow?.destroy();
                        downloadStop();
                        hubWindows[0].focus();
                        sendMessage(hubWindows[0], "open-files", { files: [savePath], merge: false });
                      }
                    });
                }
              }
            );
          } else {
            // Multiple files
            let downloadTasks: { remote: string; local: string; size: number }[] = [];
            for (const file of files) {
              if (path.extname(file) === "") {
                // Folder
                try {
                  const subFiles = await new Promise<FileEntry[] | undefined>((resolve) => {
                    sftp.readdir(downloadPath + file, (err, subList) => {
                      if (err) resolve(undefined);
                      else resolve(subList);
                    });
                  });
                  if (subFiles) {
                    const localFolderPath = path.join(savePath, file);
                    if (!fs.existsSync(localFolderPath)) {
                      fs.mkdirSync(localFolderPath, { recursive: true });
                    }
                    for (const subFile of subFiles) {
                      if (!(subFile.attrs as Stats).isDirectory() && !subFile.filename.startsWith(".")) {
                        downloadTasks.push({
                          remote: downloadPath + file + "/" + subFile.filename,
                          local: path.join(localFolderPath, subFile.filename),
                          size: subFile.attrs.size
                        });
                      }
                    }
                  }
                } catch (e) {
                  console.error(e);
                }
              } else {
                // File
                let remoteSize = file in downloadFileSizeCache ? downloadFileSizeCache[file] : 0;
                downloadTasks.push({
                  remote: downloadPath + file,
                  local: path.join(savePath, file),
                  size: remoteSize
                });
              }
            }

            let totalCount = downloadTasks.length;
            let completeCount = 0;
            let skipCount = 0;
            let allSizesTransferred: number[] = new Array(downloadTasks.length).fill(0);
            let allSizesTotal = 0;

            let tasksToDownload: { task: { remote: string; local: string; size: number }; index: number }[] = [];
            for (let i = 0; i < downloadTasks.length; i++) {
              const task = downloadTasks[i];
              let shouldSkip = false;
              try {
                if (fs.existsSync(task.local) && fs.statSync(task.local).size >= task.size) {
                  shouldSkip = true;
                }
              } catch (e) {}

              if (shouldSkip) {
                completeCount++;
                skipCount++;
              } else {
                allSizesTotal += task.size;
                tasksToDownload.push({ task, index: i });
              }
            }

            if (tasksToDownload.length === 0) {
              // All files skipped
              if (downloadWindow) sendMessage(downloadWindow, "show-alert", t("download.alertNoNewLogs"));
              return;
            }

            tasksToDownload.forEach(({ task, index }) => {
              sftp.fastGet(
                task.remote,
                task.local,
                {
                  step: (sizeTransferred) => {
                    allSizesTransferred[index] = sizeTransferred;
                    if (!downloadWindow) return;
                    let sumSizeTransferred = allSizesTransferred.reduce((a, b) => a + b, 0);
                    sendMessage(downloadWindow, "set-progress", {
                      current: sumSizeTransferred,
                      total: allSizesTotal
                    });
                  }
                },
                (error) => {
                  if (error) {
                    downloadError(error.message);
                  } else {
                    completeCount++;

                    if (completeCount >= totalCount) {
                      let message: string;
                      let newCount = completeCount - skipCount;
                      if (skipCount > 0) {
                        message = t("download.alertSavedSkipped", {
                          count: newCount,
                          skipped: skipCount,
                          path: savePath
                        });
                      } else {
                        message = t("download.alertSaved", {
                          count: completeCount,
                          path: savePath
                        });
                      }
                      if (!downloadWindow) return;
                      sendMessage(downloadWindow, "set-progress", 1);
                      sendMessage(downloadWindow, "show-alert", message);
                    }
                  }
                }
              );
            });
          }
        }
      });
    }
  });
}

// CREATE WINDOWS

/** Create the app menu. */
function setupMenu() {
  const isMac = process.platform === "darwin";
  const isEnglish = lang.startsWith("en");
  const prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);

  menuTemplate = [
    {
      role: isMac ? "appMenu" : undefined,
      label: isMac ? "" : t("menu.titles.app"),
      submenu: [
        {
          label: t("menu.app.aboutApp"),
          click() {
            createAboutWindow();
          }
        },
        ...(isMac ? [{ type: "separator" as const }] : []),
        {
          label: isMac ? t("menu.app.settings") : t("menu.app.preferencesEllipsis"),
          accelerator: "CmdOrCtrl+,",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined) return;
            openPreferences(window);
          }
        },
        ...(DISTRIBUTION === Distribution.FRC6328
          ? [
              {
                label: t("menu.app.updates"),
                click() {
                  checkForUpdate(true);
                }
              }
            ]
          : []),
        {
          label: t("menu.app.licenses"),
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined) return;
            openLicenses(window);
          }
        },
        { type: "separator" },
        {
          label: t("menu.app.assetsFolder"),
          click() {
            shell.openPath(getUserAssetsPath());
          }
        },
        {
          label: t("menu.app.customAssetsFolder"),
          type: "checkbox",
          async click(item) {
            const isCustom = item.checked;
            let prefs: Preferences = await jsonfile.readFile(PREFS_FILENAME);
            if (isCustom) {
              let result = await dialog.showOpenDialog({
                title: t("main.app.selectAssetsFolder"),
                buttonLabel: t("main.buttons.open"),
                properties: ["openDirectory", "createDirectory", "dontAddToRecent"]
              });
              if (result.filePaths.length >= 1) {
                prefs.userAssetsFolder = result.filePaths[0];
              }
            } else {
              prefs.userAssetsFolder = null;
            }
            await jsonfile.writeFile(PREFS_FILENAME, prefs);
            advantageScopeAssets = await loadAssets();
            sendAllPreferences();
            sendAssets();
          }
        },
        {
          label: t("menu.app.assetDownloadStatus"),
          click() {
            dialog.showMessageBox({
              type: "info",
              title: t("menu.app.aboutTitle"),
              message: t("main.downloadStatus.assetTitle"),
              detail: getAssetDownloadStatus(),
              buttons: [t("main.buttons.close")],
              icon: WINDOW_ICON
            });
          }
        },
        {
          label: t("menu.app.owletDownloadStatus"),
          click() {
            dialog.showMessageBox({
              type: "info",
              title: t("menu.app.aboutTitle"),
              message: t("main.downloadStatus.owletTitle"),
              detail: getOwletDownloadStatus(),
              buttons: [t("main.buttons.close")],
              icon: WINDOW_ICON
            });
          }
        },
        ...buildAppMenuSystemItems(isMac, isEnglish)
      ]
    },
    {
      label: t("menu.file.heading"),
      submenu: [
        {
          label: t("menu.file.openLogs"),
          accelerator: "CmdOrCtrl+O",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            dialog
              .showOpenDialog(window, {
                title: t("main.logs.openTitle"),
                message: t("main.logs.openMessage"),
                properties: ["openFile", "multiSelections"],
                filters: [
                  {
                    name: t("main.logs.robotLogsFilter"),
                    extensions: ["rlog", "wpilog", "wpilogxz", "hoot", "revlog", "log", "csv", "dslog", "dsevents"]
                  }
                ]
              })
              .then((files) => {
                if (files.filePaths.length > 0) {
                  openFilesSmart(files.filePaths, window!);
                }
              });
          }
        },
        {
          label: t("menu.file.addNewLogs"),
          accelerator: "CmdOrCtrl+Shift+O",
          async click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            dialog
              .showOpenDialog(window, {
                title: t("main.logs.addTitle"),
                properties: ["openFile", "multiSelections"],
                filters: [
                  {
                    name: t("main.logs.robotLogsFilter"),
                    extensions: ["rlog", "wpilog", "wpilogxz", "hoot", "revlog", "log", "csv", "dslog", "dsevents"]
                  }
                ]
              })
              .then((files) => {
                if (files.filePaths.length > 0) {
                  sendMessage(window!, "open-files", { files: files.filePaths, merge: true });
                }
              });
          }
        },
        {
          label: t("menu.file.connectRobot"),
          type: "submenu",
          submenu: [
            {
              label: t("menu.file.default"),
              accelerator: "CmdOrCtrl+K",
              click(_, baseWindow) {
                const window = baseWindow as BrowserWindow | undefined;
                if (window === undefined || !hubWindows.includes(window)) return;
                sendMessage(window, "start-live", "robot");
              }
            },
            { type: "separator" },
            ...(["nt4", "nt4-akit", "nt4-systemcore", "phoenix", "rlog", "ftcdashboard"] as const).map(
              (liveMode: LiveMode) => {
                let item: Electron.MenuItemConstructorOptions = {
                  label: getLiveModeName(liveMode),
                  click(_, baseWindow) {
                    const window = baseWindow as BrowserWindow | undefined;
                    if (window === undefined || !hubWindows.includes(window)) return;
                    let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
                    prefs.liveMode = liveMode;
                    jsonfile.writeFileSync(PREFS_FILENAME, prefs);
                    sendAllPreferences();
                    sendMessage(window, "start-live", "robot");
                  }
                };
                return item;
              }
            )
          ]
        },
        {
          label: t("menu.file.connectSim"),
          type: "submenu",
          submenu: [
            {
              label: t("menu.file.default"),
              accelerator: "CmdOrCtrl+Shift+K",
              click(_, baseWindow) {
                const window = baseWindow as BrowserWindow | undefined;
                if (window === undefined || !hubWindows.includes(window)) return;
                sendMessage(window, "start-live", "sim");
              }
            },
            { type: "separator" },
            ...(["nt4", "nt4-akit", "nt4-systemcore", "phoenix", "rlog", "ftcdashboard"] as const).map(
              (liveMode: LiveMode) => {
                let item: Electron.MenuItemConstructorOptions = {
                  label: getLiveModeName(liveMode),
                  click(_, baseWindow) {
                    const window = baseWindow as BrowserWindow | undefined;
                    if (window === undefined || !hubWindows.includes(window)) return;
                    let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
                    prefs.liveMode = liveMode;
                    jsonfile.writeFileSync(PREFS_FILENAME, prefs);
                    sendAllPreferences();
                    sendMessage(window, "start-live", "sim");
                  }
                };
                return item;
              }
            )
          ]
        },
        {
          label: t("menu.file.connectDs"),
          accelerator: "CmdOrCtrl+Alt+Shift+K",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            const sourceWindow = window !== undefined && hubWindows.includes(window) ? window : null;
            connectDsSmart(sourceWindow);
          }
        },
        {
          label: t("menu.file.downloadLogs"),
          accelerator: "CmdOrCtrl+D",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined) return;
            openDownload(window);
          }
        },
        { type: "separator" },
        {
          label: t("menu.file.usbAddress"),
          type: "checkbox",
          checked: prefs.systemcoreStaticAddress === "usb",
          click(item) {
            let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
            prefs.systemcoreStaticAddress = item.checked ? "usb" : "";
            jsonfile.writeFileSync(PREFS_FILENAME, prefs);
            sendAllPreferences();
          }
        },
        {
          label: t("menu.file.wifiAddress"),
          type: "checkbox",
          checked: prefs.systemcoreStaticAddress === "wifi",
          click(item) {
            let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
            prefs.systemcoreStaticAddress = item.checked ? "wifi" : "";
            jsonfile.writeFileSync(PREFS_FILENAME, prefs);
            sendAllPreferences();
          }
        },
        { type: "separator" },
        {
          label: t("menu.file.exportData"),
          accelerator: "CmdOrCtrl+E",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            sendMessage(window, "start-export");
          }
        },
        {
          label: t("menu.file.publishNt"),
          submenu: [
            {
              label: t("menu.file.connectRobot"),
              accelerator: "CmdOrCtrl+P",
              click(_, baseWindow) {
                const window = baseWindow as BrowserWindow | undefined;
                if (window === undefined || !hubWindows.includes(window)) return;
                sendMessage(window, "start-publish", false);
              }
            },
            {
              label: t("menu.file.connectSim"),
              accelerator: "CmdOrCtrl+Shift+P",
              click(_, baseWindow) {
                const window = baseWindow as BrowserWindow | undefined;
                if (window === undefined || !hubWindows.includes(window)) return;
                sendMessage(window, "start-publish", true);
              }
            },
            {
              label: t("menu.file.stopPublish"),
              accelerator: "CmdOrCtrl+Alt+P",
              click(_, baseWindow) {
                const window = baseWindow as BrowserWindow | undefined;
                if (window === undefined || !hubWindows.includes(window)) return;
                sendMessage(window, "stop-publish");
              }
            }
          ]
        },
        { type: "separator" },
        {
          label: t("menu.file.exportLayout"),
          click() {
            dialog
              .showSaveDialog({
                title: t("main.layout.exportTitle"),
                defaultPath: "AdvantageScope " + formatDate() + ".json",
                properties: ["createDirectory", "showOverwriteConfirmation", "dontAddToRecent"],
                filters: [{ name: t("main.layout.jsonFilter"), extensions: ["json"] }]
              })
              .then((response) => {
                if (!response.canceled) {
                  let state = stateTracker.getCurrentApplicationState() as ApplicationState & { version: string };
                  state.version = APP_VERSION;
                  jsonfile.writeFile(response.filePath!, state, { spaces: 2 });
                }
              });
          }
        },
        {
          label: t("menu.file.importLayout"),
          click() {
            dialog
              .showOpenDialog({
                title: t("main.layout.importTitle"),
                properties: ["openFile", "multiSelections"],
                filters: [{ name: t("main.layout.jsonFilter"), extensions: ["json"] }]
              })
              .then((files) => {
                if (files.filePaths.length > 0) {
                  let data = jsonfile.readFileSync(files.filePaths[0]);

                  // Check for required fields
                  if (!(
                    "version" in data &&
                    "hubs" in data &&
                    Array.isArray(data.hubs) &&
                    "satellites" in data &&
                    Array.isArray(data.satellites)
                  )) {
                    const oldLayout = "layout" in data && Array.isArray(data.layout);
                    dialog.showMessageBox({
                      type: "error",
                      title: t("main.warnings.error"),
                      message: t("main.layout.failedImport"),
                      detail: oldLayout ? t("main.layout.oldDetail") : t("main.layout.invalidDetail"),
                      icon: WINDOW_ICON
                    });
                    return;
                  }

                  // Merge additional layout files
                  if (files.filePaths.length > 1) {
                    for (const file of files.filePaths.slice(1)) {
                      let additionalLayout = jsonfile.readFileSync(file);
                      if (
                        "version" in additionalLayout &&
                        "hubs" in additionalLayout &&
                        Array.isArray(additionalLayout.hubs) &&
                        "satellites" in additionalLayout &&
                        Array.isArray(additionalLayout.satellites) &&
                        additionalLayout.version === data.version
                      ) {
                        data.hubs = data.hubs.concat(additionalLayout.hubs);
                        data.satellites = data.satellites.concat(additionalLayout.satellites);
                      }
                    }
                  }

                  // Check version compatibility
                  if (app.isPackaged && data.version !== APP_VERSION) {
                    let result = dialog.showMessageBoxSync({
                      type: "warning",
                      title: t("main.warnings.warning"),
                      message: t("main.layout.versionMismatch"),
                      detail: t("main.layout.versionMismatchDetail"),
                      buttons: [t("main.buttons.continue"), t("main.buttons.cancel")],
                      icon: WINDOW_ICON
                    });
                    if (result !== 0) return;
                  }

                  // Close all current hub and satellite windows
                  hubWindows.forEach((window) => {
                    if (!window.isDestroyed()) {
                      window.close();
                    }
                  });
                  Object.values(satelliteWindows).forEach((windows) =>
                    windows.forEach((window) => {
                      if (!window.isDestroyed()) {
                        window.close();
                      }
                    })
                  );

                  // Create new windows based on layout
                  let applicationState = data as ApplicationState;
                  applicationState.hubs.forEach((hubState) => {
                    createHubWindow(hubState);
                  });
                  applicationState.satellites.forEach((satelliteState) => {
                    createSatellite({ state: satelliteState });
                  });
                }
              });
          }
        },
        {
          label: t("menu.file.resetDsLayout"),
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            const result = dialog.showMessageBoxSync(window, {
              type: "warning",
              title: t("main.warnings.warning"),
              message: t("main.layout.resetDsQuery"),
              detail: t("main.layout.resetDsDetail"),
              buttons: [t("main.buttons.reset"), t("main.buttons.cancel")],
              defaultId: 0,
              cancelId: 1,
              icon: WINDOW_ICON
            });
            if (result !== 0) return;
            sendMessage(window, "restore-state", getDefaultDsLayout());
          }
        },
        { type: "separator" },
        {
          label: t("menu.file.newWindow"),
          accelerator: "CommandOrControl+N",
          click() {
            createHubWindow();
          }
        },
        {
          label: t("menu.file.closeWindow"),
          accelerator: "Shift+CmdOrCtrl+W",
          click(_, window) {
            window?.close();
          }
        }
      ]
    },
    buildEditMenu(isEnglish),
    buildViewMenu(isEnglish, [
      {
        label: t("menu.lineGraph.zoomEnabled"),
        accelerator: "CmdOrCtrl+\\",
        click(_, baseWindow) {
          const window = baseWindow as BrowserWindow | undefined;
          if (window === undefined || !hubWindows.includes(window)) return;
          sendMessage(window, "zoom-enabled");
        }
      },
      { type: "separator" },
      {
        label: t("menu.view.toggleSidebar"),
        accelerator: "CmdOrCtrl+.",
        click(_, baseWindow) {
          const window = baseWindow as BrowserWindow | undefined;
          if (window === undefined || !hubWindows.includes(window)) return;
          sendMessage(window, "toggle-sidebar");
        }
      },
      {
        label: t("menu.view.toggleControls"),
        accelerator: "CmdOrCtrl+/",
        click(_, baseWindow) {
          const window = baseWindow as BrowserWindow | undefined;
          if (window === undefined || !hubWindows.includes(window)) return;
          sendMessage(window, "toggle-controls");
        }
      }
    ]),
    {
      label: t("menu.tabs.heading"),
      submenu: [
        {
          label: t("menu.tabs.newTab"),
          submenu: getAllTabTypes()
            .slice(1)
            .map((tabType) => {
              return {
                label: getTabIcon(tabType) + " " + getDefaultTabTitle(tabType),
                accelerator: getTabAccelerator(tabType),
                click(_, baseWindow) {
                  const window = baseWindow as BrowserWindow | undefined;
                  if (window === undefined || !hubWindows.includes(window)) return;
                  sendMessage(window, "new-tab", tabType);
                }
              };
            })
        },
        {
          label: t("menu.tabs.newTabShortcut"), // Hidden item to add keyboard shortcut
          visible: false,
          accelerator: "CmdOrCtrl+T",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window)
              newTabPopup(window, {
                x: window.getBounds().width - 12,
                y: process.platform === "win32" ? 48 : 10,
                width: 0,
                height: 0
              });
          }
        },
        {
          label: t("menu.tabs.newPopOut"),
          accelerator: "CmdOrCtrl+Shift+T",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            sendMessage(window, "new-satellite");
          }
        },
        { type: "separator" },
        {
          label: t("menu.tabs.prevTab"),
          accelerator: "CmdOrCtrl+Left",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            sendMessage(window, "move-tab", -1);
          }
        },
        {
          label: t("menu.tabs.nextTab"),
          accelerator: "CmdOrCtrl+Right",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            sendMessage(window, "move-tab", 1);
          }
        },
        { type: "separator" },
        {
          label: t("menu.tabs.shiftLeft"),
          accelerator: "CmdOrCtrl+[",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            sendMessage(window, "shift-tab", -1);
          }
        },
        {
          label: t("menu.tabs.shiftRight"),
          accelerator: "CmdOrCtrl+]",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined || !hubWindows.includes(window)) return;
            sendMessage(window, "shift-tab", 1);
          }
        },
        { type: "separator" },
        {
          label: t("menu.tabs.closeTab"),
          accelerator: "CmdOrCtrl+W",
          click(_, baseWindow) {
            const window = baseWindow as BrowserWindow | undefined;
            if (window === undefined) return;
            if (hubWindows.includes(window)) {
              sendMessage(window, "close-tab", false);
            } else {
              window.destroy();
            }
          }
        }
      ]
    },
    buildWindowMenu(isMac, isEnglish, (baseWindow) => {
      hubWindows.forEach((window) => {
        if (!window.isDestroyed()) {
          window.moveTop();
        }
      });
      if (downloadWindow && !downloadWindow.isDestroyed()) downloadWindow.moveTop();
      if (prefsWindow && !prefsWindow.isDestroyed()) prefsWindow?.moveTop();
      if (licensesWindow && !licensesWindow.isDestroyed()) licensesWindow?.moveTop();
      Object.values(satelliteWindows).forEach((windows) =>
        windows.forEach((window) => {
          if (!window.isDestroyed()) {
            window.moveTop();
          }
        })
      );
      baseWindow?.moveTop();
    }),
    {
      role: "help",
      label: t("menu.titles.help"),
      submenu: [
        {
          label: t("menu.help.reportProblem"),
          click() {
            shell.openExternal("https://github.com/" + GITHUB_REPOSITORY + "/issues");
          }
        },
        {
          label: t("menu.help.contactUs"),
          click() {
            shell.openExternal("mailto:software@team6328.org");
          }
        },
        {
          label: t("menu.help.githubRepo"),
          click() {
            shell.openExternal("https://github.com/" + GITHUB_REPOSITORY);
          }
        },
        {
          label: t("menu.help.wpilibDocs"),
          click() {
            shell.openExternal(getWpilibDocsUrl("https://docs.wpilib.org", lang));
          }
        },
        {
          label: t("menu.help.littletonRobotics"),
          click() {
            shell.openExternal("https://littletonrobotics.org");
          }
        }
      ]
    }
  ];

  const menu = buildMenuFromTemplate(menuTemplate);
  Menu.setApplicationMenu(menu);
  BrowserWindow.getAllWindows().forEach((w) => {
    if (!hubWindows.includes(w)) w.setMenu(null);
  });
}

/** Creates the "About AdvantageScope" window. */
function createAboutWindow() {
  let detailLines: string[] = [];
  detailLines.push("Version: " + (app.isPackaged ? formatVersion(app.getVersion()) : "Development"));
  detailLines.push("Distribution: " + (DISTRIBUTION === Distribution.WPILib ? "WPILib" : "FRC 6328"));
  detailLines.push("Platform: " + process.platform + "-" + process.arch);
  detailLines.push("Build Date: " + BUILD_DATE);
  detailLines.push("Language: " + lang);
  detailLines.push("Electron: " + process.versions.electron);
  detailLines.push("Chromium: " + process.versions.chrome);
  detailLines.push("Node: " + process.versions.node);
  let detail = detailLines.join("\n");
  dialog
    .showMessageBox({
      type: "info",
      title: t("menu.app.aboutTitle"),
      message: "AdvantageScope",
      detail: COPYRIGHT + "\n\n" + detail,
      buttons: [
        t("main.buttons.close"),
        process.platform === "win32" ? t("main.buttons.copyCloseWin") : t("main.buttons.copyCloseMac")
      ],
      defaultId: 0,
      icon: WINDOW_ICON
    })
    .then((response) => {
      if (response.response === 1) {
        clipboard.writeText(detail);
      }
    });
}

/** Creates a new hub window. */
function createHubWindow(state?: WindowState, layoutOverride?: any) {
  let prefs: BrowserWindowConstructorOptions = {
    minWidth: 800,
    minHeight: 400,
    icon: WINDOW_ICON,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      backgroundThrottling: false,
      webviewTag: true
    }
  };

  // Manage window state
  let focusedWindow = BrowserWindow.getFocusedWindow();
  if (state !== undefined) {
    prefs.x = state.x;
    prefs.y = state.y;
    prefs.width = state.width;
    prefs.height = state.height;
  } else if (focusedWindow !== null) {
    let bounds = focusedWindow.getBounds();
    prefs.x = bounds.x + 30;
    prefs.y = bounds.y + 30;
    prefs.width = bounds.width;
    prefs.height = bounds.height;
  } else {
    prefs.width = HUB_DEFAULT_WIDTH;
    prefs.height = HUB_DEFAULT_HEIGHT;
  }

  // Set fancy window effects
  switch (process.platform) {
    case "darwin":
      prefs.vibrancy = "sidebar";
      prefs.titleBarStyle = "hiddenInset";
      break;
    case "win32":
      let releaseSplit = os.release().split(".");
      if (Number(releaseSplit[releaseSplit.length - 1]) >= 22621) {
        // Windows 11 22H2
        prefs.backgroundMaterial = "acrylic";
      }

      prefs.titleBarStyle = "hidden";
      let overlayOptions: TitleBarOverlay = {
        color: "#00000000",
        symbolColor: nativeTheme.shouldUseDarkColors ? "#ffffff" : "#000000",
        height: 38
      };
      prefs.titleBarOverlay = overlayOptions;
      nativeTheme.addListener("updated", () => {
        if (window) {
          overlayOptions.symbolColor = nativeTheme.shouldUseDarkColors ? "#ffffff" : "#000000";
          window.setTitleBarOverlay(overlayOptions);
        }
      });
      break;
  }

  // Create window
  let window = new BrowserWindow(prefs);
  hubWindows.push(window);
  if (process.platform === "linux") {
    window.setMenuBarVisibility(false);
  }

  // Add touch bar menu
  let resetTouchBar = () => {
    let newCreated = false;
    let slider = new TouchBar.TouchBarSlider({
      value: window.id in hubTouchBarSliders ? hubTouchBarSliders[window.id].value : 0,
      minValue: 0,
      maxValue: 10000,
      change(newValue) {
        sendMessage(window, "update-touch-bar-slider", newValue / slider.maxValue);
      }
    });
    hubTouchBarSliders[window.id] = slider;
    window.setTouchBar(
      new TouchBar({
        items: [
          new TouchBar.TouchBarOtherItemsProxy(),
          new TouchBar.TouchBarPopover({
            icon: nativeImage.createFromPath(path.join(__dirname, "../icons/touch-bar-plus.png")),
            showCloseButton: true,
            items: new TouchBar({
              items: [
                new TouchBar.TouchBarScrubber({
                  selectedStyle: "background",
                  continuous: false,
                  items: getAllTabTypes()
                    .slice(1)
                    .map((type) => {
                      return {
                        label: getTabIcon(type) + " " + getDefaultTabTitle(type)
                      };
                    }),
                  select(index) {
                    if (newCreated) return;
                    newCreated = true;
                    sendMessage(window, "new-tab", index + 1);
                    setTimeout(resetTouchBar, 350);
                  }
                })
              ]
            })
          }),
          slider
        ]
      })
    );
  };
  resetTouchBar();

  // Open docs URLs in browser
  window.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: "deny" };
  });

  // Show window when loaded
  let firstLoad = true;
  let createPorts = () => {
    const { port1, port2 } = new MessageChannelMain();
    window.webContents.postMessage("port", null, [port1]);
    windowPorts[window.id] = port2;
    port2.on("message", (event) => {
      handleHubMessage(window, event.data);
    });
    port2.start();
  };
  createPorts(); // Create ports immediately so messages can be queued
  window.webContents.on("dom-ready", () => {
    if (!firstLoad) {
      createPorts(); // Create ports on reload
      rlogSockets[window.id]?.destroy(); // Destroy any existing RLOG sockets
    }

    // Launch dev tools
    if (firstLoad && !app.isPackaged) {
      window.webContents.openDevTools();
    }

    // Init messages
    sendMessage(window, "set-assets", advantageScopeAssets);
    sendMessage(window, "set-fullscreen", window.isFullScreen());
    sendMessage(window, "set-battery", powerMonitor.isOnBatteryPower());
    sendMessage(window, "set-version", {
      platform: process.platform,
      platformRelease: os.release(),
      platformArch: app.runningUnderARM64Translation ? "arm64" : process.arch, // Arch of OS, not this binary
      appVersion: APP_VERSION
    });
    sendMessage(window, "show-update-button", updateChecker.getShouldPrompt());
    sendMessage(window, "show-feedback-button", isBeta());
    sendMessage(window, "show-when-ready");
    sendAllPreferences();
    sendActiveSatellites();
    if (fs.existsSync(TYPE_MEMORY_FILENAME)) {
      sendMessage(window, "restore-type-memory", jsonfile.readFileSync(TYPE_MEMORY_FILENAME));
    }
    if (firstLoad && layoutOverride !== undefined) {
      sendMessage(window, "restore-state", layoutOverride);
    } else if (firstLoad && state !== undefined) {
      sendMessage(window, "restore-state", state.state);
    } else {
      let cachedState = stateTracker.getRendererState(window);
      if (cachedState !== undefined) {
        sendMessage(window, "restore-state", stateTracker.getRendererState(window));
      }
    }
    firstLoad = false;

    // Beta init
    let showStartupPopups = () => {
      let allowLocalizationPopup = true;
      if (isBeta()) {
        if (isBetaExpired()) {
          allowLocalizationPopup = false;
          let expiredDetail = "";
          if (isAlpha()) {
            expiredDetail =
              DISTRIBUTION === Distribution.WPILib
                ? t("main.survey.expiredAlphaWpilib")
                : t("main.survey.expiredAlphaGithub");
          } else {
            expiredDetail =
              DISTRIBUTION === Distribution.WPILib
                ? t("main.survey.expiredBetaWpilib")
                : t("main.survey.expiredBetaGithub");
          }
          dialog
            .showMessageBox(window, {
              type: "info",
              title: t("main.warnings.alert"),
              message: isAlpha() ? t("main.survey.alphaComplete") : t("main.survey.betaComplete"),
              detail: expiredDetail,
              buttons: [t("main.buttons.quit"), t("main.buttons.ignore")],
              defaultId: 0
            })
            .then((result) => {
              if (result.response === 0) app.quit();
            });
        } else if (!isBetaWelcomeComplete()) {
          if (lang === "en-US") {
            // Skip beta welcome for non-English users, since there is a separate popup explaining how to provide feedback on translations (and we don't want to overwhelm the user with popups).
            openBetaWelcome(window);
          }
        } else if (shouldPromptBetaSurvey()) {
          allowLocalizationPopup = false;

          dialog
            .showMessageBox(window, {
              type: "info",
              title: t("main.warnings.alert"),
              message: t("main.survey.feedbackQuery"),
              detail: isAlpha() ? t("main.survey.feedbackAlphaDetail") : t("main.survey.feedbackBetaDetail"),
              buttons: [t("main.buttons.open"), t("main.survey.notNow")],
              defaultId: 0
            })
            .then((result) => {
              if (result.response === 0) {
                openBetaSurvey();
              } else {
                delayBetaSurvey();
              }
            });
        }
      }

      // Localization feedback popup
      let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
      if (lang !== "en-US" && !prefs.skipLanguageWarning && allowLocalizationPopup) {
        dialog
          .showMessageBox(window, {
            type: "info",
            title: t("main.warnings.alert"),
            message: t("main.language.welcomeMessage"),
            detail: t("main.language.welcomeDetail"),
            checkboxLabel: t("main.buttons.dontShowAgain"),
            buttons: [t("main.buttons.ok")],
            defaultId: 0,
            icon: WINDOW_ICON
          })
          .then((response) => {
            saveBetaWelcomeComplete(); // Mark beta welcome as complete so that the user doesn't get another popup later
            if (response.checkboxChecked) {
              prefs.skipLanguageWarning = true;
              jsonfile.writeFileSync(PREFS_FILENAME, prefs);
              sendAllPreferences();
            }
          });
      }
    };

    if (window.isVisible()) {
      showStartupPopups();
    } else {
      window.once("show", showStartupPopups);
    }
  });
  window.on("close", (event) => {
    if (hubExportingIds.has(window.id)) {
      const choice = dialog.showMessageBoxSync(window, {
        type: "info",
        title: t("main.warnings.warning"),
        message: t("main.warnings.exportInProgress"),
        detail: t("main.warnings.exportInProgressDetail"),
        buttons: [t("main.buttons.dontClose"), t("main.buttons.close")],
        defaultId: 0
      });
      if (choice === 0) event.preventDefault();
    }
  });
  window.once("closed", () => {
    const index = hubWindows.indexOf(window);
    if (index !== -1) hubWindows.splice(index, 1);
  });
  window.on("enter-full-screen", () => sendMessage(window, "set-fullscreen", true));
  window.on("leave-full-screen", () => sendMessage(window, "set-fullscreen", false));
  window.on("blur", () => sendMessage(window, "set-focused", false));
  window.on("focus", () => {
    sendMessage(window, "set-focused", true);
    hubWindows.splice(hubWindows.indexOf(window), 1);
    hubWindows.splice(0, 0, window);
  });
  powerMonitor.on("on-ac", () => sendMessage(window, "set-battery", false));
  powerMonitor.on("on-battery", () => sendMessage(window, "set-battery", true));
  window.loadFile(path.join(__dirname, "../www/hub.html"));

  return window;
}

/**
 * Configures a fixed-width BrowserWindow to automatically size its content height
 * to fit its rendered document, showing the window once the initial layout settles.
 */
function setupAutoHeightWindow(
  window: Electron.BrowserWindow,
  width: number,
  parentWindow: Electron.BrowserWindow,
  centerOnParent = false
) {
  window.setMenu(null);
  window.setMenuBarVisibility(false);

  let hasShown = false;
  window.webContents.ipc.on("set-content-height", (_event, height: number) => {
    if (window.isDestroyed()) return;
    const display = !parentWindow.isDestroyed()
      ? screen.getDisplayMatching(parentWindow.getBounds())
      : screen.getDisplayMatching(window.getBounds());
    const maxHeight = Math.max(200, Math.floor(display.workAreaSize.height * 0.85));
    const targetHeight = Math.max(1, Math.min(Math.ceil(height), maxHeight));

    // Temporarily enable resizing so setContentSize is honored reliably on Windows
    window.setResizable(true);
    window.setContentSize(width, targetHeight);
    window.setResizable(false);

    if (!hasShown) {
      hasShown = true;
      if ((centerOnParent || process.platform !== "darwin") && !parentWindow.isDestroyed()) {
        const parentBounds = parentWindow.getBounds();
        const winBounds = window.getBounds();
        const x = Math.floor(parentBounds.x + parentBounds.width / 2 - winBounds.width / 2);
        const y = Math.max(
          display.workArea.y,
          Math.floor(parentBounds.y + parentBounds.height / 2 - winBounds.height / 2)
        );
        window.setPosition(x, y);
      }
      window.show();
    }
  });

  window.webContents.on("dom-ready", () => {
    if (!window.isDestroyed()) {
      window.webContents.send("enable-auto-height");
    }
  });
}

/**
 * Creates a new window to edit axis range.
 * @param parentWindow The parent window to use for alignment
 * @param range The window range
 * @param callback Window callback
 */
function createEditRangeWindow(
  parentWindow: Electron.BrowserWindow,
  range: [number, number],
  callback: (range: [number, number]) => void
) {
  const width = 300;
  const editWindow = new BrowserWindow({
    width: width,
    height: 100,
    useContentSize: true,
    resizable: false,
    autoHideMenuBar: true,
    icon: WINDOW_ICON,
    show: false,

    parent: parentWindow,
    modal: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  setupAutoHeightWindow(editWindow, width, parentWindow);
  editWindow.webContents.on("dom-ready", () => {
    // Create ports on reload
    const { port1, port2 } = new MessageChannelMain();
    editWindow.webContents.postMessage("port", null, [port1]);
    port2.postMessage(range);
    port2.on("message", (event) => {
      editWindow.destroy();
      callback(event.data);
    });
    editWindow.on("blur", () => port2.postMessage({ isFocused: false }));
    editWindow.on("focus", () => port2.postMessage({ isFocused: true }));
    port2.start();
  });
  editWindow.loadFile(path.join(__dirname, "../www/editRange.html"));
}

/**
 * Creates a new window to edit unit conversion for axis.
 * @param parentWindow The parent window to use for alignment
 * @param unitConversion Unit conversion preset to use.
 * @param callback Window callback
 */
function createUnitConversionWindow(
  parentWindow: Electron.BrowserWindow,
  unitConversion: Units.UnitConversionPreset,
  callback: (unitConversion: Units.UnitConversionPreset | null) => void
) {
  const width = 300;
  const unitConversionWindow = new BrowserWindow({
    width: width,
    height: 100,
    useContentSize: true,
    resizable: false,
    autoHideMenuBar: true,
    icon: WINDOW_ICON,
    show: false,
    parent: parentWindow,
    modal: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  setupAutoHeightWindow(unitConversionWindow, width, parentWindow);
  unitConversionWindow.webContents.on("dom-ready", () => {
    // Create ports on reload
    const { port1, port2 } = new MessageChannelMain();
    unitConversionWindow.webContents.postMessage("port", null, [port1]);
    port2.postMessage(unitConversion);
    port2.on("message", (event) => {
      unitConversionWindow.destroy();
      callback(event.data);
    });
    unitConversionWindow.on("blur", () => port2.postMessage({ isFocused: false }));
    unitConversionWindow.on("focus", () => port2.postMessage({ isFocused: true }));
    port2.start();
  });
  unitConversionWindow.loadFile(path.join(__dirname, "../www/unitConversion.html"));
}

/**
 * Creates a new window to edit a tab name.
 * @param parentWindow The parent window to use for alignment
 * @param name Name to use.
 * @param callback Window callback.
 */
function createRenameTabWindow(
  parentWindow: Electron.BrowserWindow,
  name: string,
  callback: (newName: string) => void
) {
  const width = 300;
  const renameTabWindow = new BrowserWindow({
    width: width,
    height: 100,
    useContentSize: true,
    resizable: false,
    autoHideMenuBar: true,
    icon: WINDOW_ICON,
    show: false,
    parent: parentWindow,
    modal: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  setupAutoHeightWindow(renameTabWindow, width, parentWindow);
  renameTabWindow.webContents.on("dom-ready", () => {
    // Create ports on reload
    const { port1, port2 } = new MessageChannelMain();
    renameTabWindow.webContents.postMessage("port", null, [port1]);
    port2.postMessage(name);
    port2.on("message", (event) => {
      renameTabWindow.destroy();
      callback(event.data);
    });
    renameTabWindow.on("blur", () => port2.postMessage({ isFocused: false }));
    renameTabWindow.on("focus", () => port2.postMessage({ isFocused: true }));
    port2.start();
  });
  renameTabWindow.loadFile(path.join(__dirname, "../www/renameTab.html"));
}

/**
 * Creates a new window to edit the 3D field FOV.
 * @param parentWindow The parent window to use for alignment
 * @param fov Current FOV.
 * @param callback Window callback.
 */
function createEditFovWindow(parentWindow: Electron.BrowserWindow, fov: number, callback: (newFov: number) => void) {
  const width = 300;
  const editFovWindow = new BrowserWindow({
    width: width,
    height: 100,
    useContentSize: true,
    resizable: false,
    autoHideMenuBar: true,
    icon: WINDOW_ICON,
    show: false,

    parent: parentWindow,
    modal: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  setupAutoHeightWindow(editFovWindow, width, parentWindow);
  editFovWindow.webContents.on("dom-ready", () => {
    // Create ports on reload
    const { port1, port2 } = new MessageChannelMain();
    editFovWindow.webContents.postMessage("port", null, [port1]);
    port2.postMessage(fov);
    port2.on("message", (event) => {
      editFovWindow.destroy();
      callback(event.data);
    });
    editFovWindow.on("blur", () => port2.postMessage({ isFocused: false }));
    editFovWindow.on("focus", () => port2.postMessage({ isFocused: true }));
    port2.start();
  });
  editFovWindow.loadFile(path.join(__dirname, "../www/editFov.html"));
}

/**
 * Creates a new window for export options.
 * @param parentWindow The parent window to use for alignment
 * @param currentLogPath The current log path
 */
function createExportWindow(parentWindow: Electron.BrowserWindow, currentLogPath: string | null) {
  const width = 300;
  const exportWindow = new BrowserWindow({
    width: width,
    height: 100,
    useContentSize: true,
    resizable: false,
    autoHideMenuBar: true,
    icon: WINDOW_ICON,
    show: false,

    parent: parentWindow,
    modal: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  setupAutoHeightWindow(exportWindow, width, parentWindow);
  let isPreparingExport = false;
  exportWindow.webContents.on("dom-ready", () => {
    // Create ports on reload
    const { port1, port2 } = new MessageChannelMain();
    exportWindow.webContents.postMessage("port", null, [port1]);
    port2.on("message", (event) => {
      if (event.data === null) {
        // Exit button
        exportWindow.destroy();
        sendMessage(parentWindow, "cancel-export");
      } else if (typeof event.data === "string") {
        // Help button
        shell.openExternal(event.data);
      } else if (typeof event.data === "object") {
        // Confirm
        let exportOptions: ExportOptions = event.data;
        let extension = exportOptions.format.startsWith("csv") ? "csv" : exportOptions.format;
        let defaultPath = undefined;
        if (currentLogPath !== null) {
          let pathComponents = currentLogPath.split(".");
          pathComponents.pop();
          defaultPath = pathComponents.join(".") + "." + extension;
        }
        let fileFilters: FileFilter[] = [];
        switch (extension) {
          case "csv":
            fileFilters = [{ name: t("main.logs.csvFilter"), extensions: ["csv"] }];
            break;
          case "wpilog":
            fileFilters = [{ name: t("main.logs.extensionWpilog"), extensions: ["wpilog"] }];
            break;
          case "mcap":
            fileFilters = [{ name: t("main.logs.mcapFilter"), extensions: ["mcap"] }];
            break;
        }
        dialog
          .showSaveDialog(exportWindow, {
            title: t("main.logs.downloadFileTitle"),
            defaultPath: defaultPath,
            properties: ["createDirectory", "showOverwriteConfirmation", "dontAddToRecent"],
            filters: fileFilters
          })
          .then((response) => {
            if (!response.canceled) {
              isPreparingExport = true;
              exportWindow.destroy();
              sendMessage(parentWindow, "prepare-export", { path: response.filePath, options: exportOptions });
            }
          });
      }
    });
    exportWindow.on("closed", () => {
      if (!isPreparingExport) {
        sendMessage(parentWindow, "cancel-export");
      }
    });
    exportWindow.on("blur", () => port2.postMessage({ isFocused: false }));
    exportWindow.on("focus", () => port2.postMessage({ isFocused: true }));
    port2.start();
  });
  exportWindow.loadFile(path.join(__dirname, "../www/export.html"));
}

/**
 * Creates a new satellite window.
 * @param parentWindow The parent (source) window
 * @param uuid UUID to use.
 * @param type TabType to use.
 */
function createSatellite(
  config:
    | {
        parentWindow: Electron.BrowserWindow;
        uuid: string;
        type: TabType;
      }
    | {
        state: SatelliteWindowState;
      }
) {
  const configData = !("state" in config)
    ? (config as {
        parentWindow: Electron.BrowserWindow;
        uuid: string;
        type: TabType;
      })
    : undefined;
  const state = "state" in config ? config.state : undefined;
  const uuid = configData !== undefined ? configData.uuid : state!.uuid;

  const width = state === undefined ? SATELLITE_DEFAULT_WIDTH : state.width;
  const height = state === undefined ? SATELLITE_DEFAULT_HEIGHT : state.height;
  const x =
    configData === undefined
      ? state?.x
      : Math.floor(configData.parentWindow.getBounds().x + configData.parentWindow.getBounds().width / 2 - width / 2);
  const y =
    configData === undefined
      ? state?.y
      : Math.floor(configData.parentWindow.getBounds().y + configData.parentWindow.getBounds().height / 2 - height / 2);
  const satellite = new BrowserWindow({
    width: width,
    height: height,
    x: x,
    y: y,
    minWidth: 200,
    minHeight: 100,
    resizable: true,
    icon: WINDOW_ICON,
    show: false,

    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });
  satellite.setMenu(null);
  satellite.setMenuBarVisibility(false);
  satellite.once("ready-to-show", satellite.show);
  satellite.loadFile(path.join(__dirname, "../www/satellite.html"));
  let firstLoad = true;
  satellite.webContents.on("dom-ready", () => {
    // Create ports on reload
    const { port1, port2 } = new MessageChannelMain();
    satellite.webContents.postMessage("port", null, [port1]);
    windowPorts[satellite.id] = port2;
    port2.on("message", (event) => {
      let message: NamedMessage = event.data;
      switch (message.name) {
        case "set-aspect-ratio":
          let aspectRatio = message.data.aspectRatio;
          let lock = message.data.lock;
          if (aspectRatio === null) {
            satellite.setAspectRatio(0);
          } else {
            let originalSize = satellite.getContentSize();
            let originalArea = originalSize[0] * originalSize[1];
            let newY = Math.sqrt(originalArea / aspectRatio);
            let newX = aspectRatio * newY;
            if (lock) {
              satellite.setAspectRatio(aspectRatio);
            } else {
              satellite.setAspectRatio(0);
            }
            satellite.setContentSize(Math.round(newX), Math.round(newY));
          }
          break;

        case "ask-3d-camera":
          select3DCameraPopup(
            satellite,
            message.data.position,
            message.data.options,
            message.data.selectedIndex,
            message.data.fov,
            message.data.isFTC
          );
          break;

        case "ask-2d-camera":
          select2DCameraPopup(satellite, message.data.position, message.data.selectedIndex);
          break;

        case "add-table-range":
          hubWindows.forEach((window) => {
            sendMessage(window, "add-table-range", {
              controllerUUID: uuid,
              rendererUUID: message.data.uuid,
              range: message.data.range
            });
          });
          break;

        case "save-state":
          stateTracker.saveRendererState(satellite, message.data);
          break;

        case "update-preferences":
          {
            let prefs: Preferences = jsonfile.readFileSync(PREFS_FILENAME);
            mergePreferences(prefs, message.data);
            jsonfile.writeFileSync(PREFS_FILENAME, prefs);
            sendAllPreferences();
          }
          break;

        case "call-selection-setter":
          message.data.uuid = configData !== undefined ? configData.uuid : state!.uuid;
          hubWindows.forEach((window) => {
            sendMessage(window, "call-selection-setter", message.data);
          });
          break;

        case "open-link":
          shell.openExternal(message.data);
          break;

        default:
          console.warn("Unknown message from satellite renderer process", message);
          break;
      }
    });
    port2.start();
    sendMessage(satellite, "set-assets", advantageScopeAssets);
    sendMessage(satellite, "set-battery", powerMonitor.isOnBatteryPower());
    if (firstLoad) {
      if (configData !== undefined) {
        sendMessage(satellite, "set-type", configData.type);
      } else if (state !== undefined) {
        sendMessage(satellite, "restore-state", state.state);
      }
    } else {
      let cachedState = stateTracker.getRendererState(satellite);
      if (cachedState !== undefined) {
        sendMessage(satellite, "restore-state", stateTracker.getRendererState(satellite));
      }
    }
    sendAllPreferences();
    firstLoad = false;
  });
  satellite.webContents.setWindowOpenHandler((details) => {
    // Open docs URLs in browser
    shell.openExternal(details.url);
    return { action: "deny" };
  });
  powerMonitor.on("on-ac", () => sendMessage(satellite, "set-battery", false));
  powerMonitor.on("on-battery", () => sendMessage(satellite, "set-battery", true));

  if (!(uuid in satelliteWindows)) {
    satelliteWindows[uuid] = [];
  }
  satelliteWindows[uuid].push(satellite);
  stateTracker.saveSatelliteIds(satelliteWindows);
  sendActiveSatellites();
  satellite.once("closed", () => {
    satelliteWindows[uuid!].splice(satelliteWindows[uuid!].indexOf(satellite), 1);
    stateTracker.saveSatelliteIds(satelliteWindows);
    sendActiveSatellites();
  });
}

/**
 * Creates a new preferences window if it doesn't already exist.
 * @param parentWindow The parent window to use for alignment
 */
function openPreferences(parentWindow: Electron.BrowserWindow) {
  if (prefsWindow !== null && !prefsWindow.isDestroyed()) {
    prefsWindow.focus();
    return;
  }

  const width = 400;
  prefsWindow = new BrowserWindow({
    width: width,
    height: 100,
    useContentSize: true,
    resizable: false,
    autoHideMenuBar: true,
    alwaysOnTop: true,
    icon: WINDOW_ICON,
    show: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  setupAutoHeightWindow(prefsWindow, width, parentWindow, true);
  prefsWindow.webContents.on("dom-ready", () => {
    // Create ports on reload
    const { port1, port2 } = new MessageChannelMain();
    prefsWindow?.webContents.postMessage("port", null, [port1]);
    port2.postMessage({ platform: process.platform, prefs: jsonfile.readFileSync(PREFS_FILENAME) });
    port2.on("message", (event) => {
      // Check if language has changed
      let oldLang = lang;
      let newLang = getLocale(event.data);
      let restart = false;
      if (newLang !== oldLang) {
        let result = dialog.showMessageBoxSync(prefsWindow!, {
          type: "info",
          title: t("main.warnings.warning", { lng: newLang }),
          message: t("main.language.restartTitle", { lng: newLang }),
          detail: t("main.language.restart", { lng: newLang }) + "\n\n" + t("main.language.restart"),
          buttons: [
            t("main.buttons.cancel", { lng: newLang }) + " / " + t("main.buttons.cancel"),
            t("main.buttons.restart", { lng: newLang }) + " / " + t("main.buttons.restart")
          ],
          defaultId: 1
        });
        if (result === 0) {
          return;
        } else {
          restart = true;
        }
      }

      // Update preferences
      prefsWindow?.destroy();
      jsonfile.writeFileSync(PREFS_FILENAME, event.data);
      sendAllPreferences();

      // Restart if needed
      if (restart) {
        app.relaunch();
        app.quit();
      }
    });
    prefsWindow?.on("blur", () => port2.postMessage({ isFocused: false }));
    prefsWindow?.on("focus", () => port2.postMessage({ isFocused: true }));
    port2.start();
  });
  prefsWindow.loadFile(path.join(__dirname, "../www/preferences.html"));
}

/**
 * Creates a new download window if it doesn't already exist.
 * @param parentWindow The parent window to use for alignment
 */
function openDownload(parentWindow: Electron.BrowserWindow) {
  if (downloadWindow !== null && !downloadWindow.isDestroyed()) {
    downloadWindow.focus();
    return;
  }

  const width = 500;
  const height = 500;
  downloadWindow = new BrowserWindow({
    width: width,
    height: height,
    minWidth: width,
    minHeight: height,
    x: Math.floor(parentWindow.getBounds().x + parentWindow.getBounds().width / 2 - width / 2),
    y: Math.floor(parentWindow.getBounds().y + parentWindow.getBounds().height / 2 - height / 2),
    resizable: true,
    alwaysOnTop: true,
    icon: WINDOW_ICON,
    show: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  downloadWindow.setMenu(null);
  downloadWindow.setMenuBarVisibility(false);
  downloadWindow.once("ready-to-show", downloadWindow.show);
  downloadWindow.once("close", downloadStop);
  downloadWindow.webContents.on("dom-ready", () => {
    // Create ports on reload
    if (downloadWindow === null) return;
    const { port1, port2 } = new MessageChannelMain();
    downloadWindow.webContents.postMessage("port", null, [port1]);
    windowPorts[downloadWindow.id] = port2;
    port2.on("message", (event) => {
      if (downloadWindow) handleDownloadMessage(event.data);
    });
    port2.start();

    // Init messages
    sendMessage(downloadWindow, "set-platform", process.platform);
    sendMessage(downloadWindow, "set-system-locale", app.getSystemLocale());
    sendAllPreferences();
  });
  downloadWindow.on("blur", () => sendMessage(downloadWindow!, "set-focused", false));
  downloadWindow.on("focus", () => sendMessage(downloadWindow!, "set-focused", true));
  downloadWindow.loadFile(path.join(__dirname, "../www/download.html"));
}

/**
 * Creates a new licenses window if it doesn't already exist.
 * @param parentWindow The parent window to use for alignment
 */
function openLicenses(parentWindow: Electron.BrowserWindow) {
  if (licensesWindow !== null && !licensesWindow.isDestroyed()) {
    licensesWindow.focus();
    return;
  }

  const width = 600;
  const height = 625;
  licensesWindow = new BrowserWindow({
    width: width,
    height: height,
    minWidth: width,
    minHeight: height,
    x: Math.floor(parentWindow.getBounds().x + parentWindow.getBounds().width / 2 - width / 2),
    y: Math.floor(parentWindow.getBounds().y + parentWindow.getBounds().height / 2 - height / 2),
    resizable: true,
    icon: WINDOW_ICON,
    show: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  licensesWindow.setMenu(null);
  licensesWindow.setMenuBarVisibility(false);
  licensesWindow.once("ready-to-show", licensesWindow.show);
  licensesWindow.once("close", downloadStop);
  licensesWindow.loadFile(path.join(__dirname, "../www/licenses.html"));
}

/**
 * Creates a new source list help window.
 * @param parentWindow The parent window to use for alignment
 */
function openSourceListHelp(parentWindow: Electron.BrowserWindow, config: SourceListConfig) {
  const width = 350;
  const height = 500;
  let helpWindow = new BrowserWindow({
    width: width,
    height: height,
    minWidth: width - 75,
    maxWidth: width + 250,
    minHeight: 200,
    x: Math.floor(parentWindow.getBounds().x + 30),
    y: Math.floor(parentWindow.getBounds().y + parentWindow.getBounds().height / 2 - height / 2),
    resizable: true,
    icon: WINDOW_ICON,
    show: false,
    fullscreenable: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Finish setup
  helpWindow.setMenu(null);
  helpWindow.setMenuBarVisibility(false);
  helpWindow.once("ready-to-show", helpWindow.show);
  helpWindow.once("close", downloadStop);
  helpWindow.webContents.on("dom-ready", () => {
    // Create ports on reload
    if (helpWindow === null) return;
    const { port1, port2 } = new MessageChannelMain();
    helpWindow.webContents.postMessage("port", null, [port1]);
    windowPorts[helpWindow.id] = port2;
    port2.start();

    // Init messages
    sendMessage(helpWindow, "set-config", config);
    sendAllPreferences();
  });
  helpWindow.loadFile(path.join(__dirname, "../www/sourceListHelp.html"));
}

/**
 * Creates a new beta help window.
 * @param parentWindow The parent window to use for alignment
 */
function openBetaWelcome(parentWindow: Electron.BrowserWindow) {
  const width = 450;
  let betaWelcome = new BrowserWindow({
    width: width,
    height: 100,
    useContentSize: true,
    resizable: false,
    autoHideMenuBar: true,
    icon: WINDOW_ICON,
    show: false,
    parent: parentWindow,
    modal: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });
  // Finish setup
  setupAutoHeightWindow(betaWelcome, width, parentWindow);
  betaWelcome.on("close", () => {
    app.quit();
  });
  betaWelcome.webContents.on("dom-ready", () => {
    // Create ports on reload
    if (betaWelcome === null) return;
    const { port1, port2 } = new MessageChannelMain();
    betaWelcome.webContents.postMessage("port", null, [port1]);
    port2.postMessage(isAlpha());
    port2.on("message", () => {
      betaWelcome.destroy();
      saveBetaWelcomeComplete();
      shouldPromptBetaSurvey(); // Ensures survey is scheduled
    });
    port2.start();
  });
  betaWelcome.loadFile(path.join(__dirname, "../www/betaWelcome.html"));
}

// DS LOG HANDLING

/**
 * Returns whether the path is a Driver Station log.
 */
function isDsLog(path: string): boolean {
  // Read the extra header from the WPILOG directory. This happens before
  // actually loading the file normally, so just parse the start of it.
  const buffer = Buffer.alloc(DS_LOG_HEADER_LENGTH);
  let fd: number | null = null;
  try {
    fd = fs.openSync(path, "r");
    if (fs.readSync(fd, buffer, 0, buffer.length, 0) < buffer.length) return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
  return isDsLogHeader(buffer);
}

/**
 * Returns whether the window has the default Driver Station layout.
 */
function isDsWindow(window: BrowserWindow): boolean {
  const state = stateTracker.getRendererState(window);
  if (state?.tabs?.tabs === undefined) return false;
  const signature = (tabs: any[]) => JSON.stringify(tabs.map((tab) => [tab.type, tab.title]));
  return signature(state.tabs.tabs) === signature(getDefaultDsLayout().tabs.tabs as any[]);
}

function createDsWindow(onReady: (window: BrowserWindow) => void) {
  const window = createHubWindow(undefined, getDefaultDsLayout());
  window.webContents.once("dom-ready", () => onReady(window));
}

/**
 * Routes a Driver Station action (opening a DS log or connecting live to the DS)
 * to a new or existing window while recommending a DS layout.
 */
function routeToDsWindow(
  sourceWindow: BrowserWindow | null,
  onTarget: (window: BrowserWindow) => void,
  strings: {
    title: string;
    message: string;
    detail: string;
    inDsWindow: string;
    inNewWindow: string;
    inThisWindow: string;
  }
) {
  const hubAlive = (window: BrowserWindow | null): window is BrowserWindow =>
    window !== null && !window.isDestroyed() && hubWindows.includes(window);
  if (sourceWindow !== null && !hubAlive(sourceWindow)) sourceWindow = null;

  const dsWindow = hubWindows.find((window) => hubAlive(window) && isDsWindow(window));

  if (sourceWindow === null && !hubWindows.some(hubAlive)) {
    createDsWindow(onTarget);
    return;
  }
  if (sourceWindow !== null && isDsWindow(sourceWindow)) {
    onTarget(sourceWindow);
    return;
  }

  const buttons: string[] = [];
  const actions: (() => void)[] = [];
  if (dsWindow !== undefined) {
    const target = dsWindow;
    buttons.push(strings.inDsWindow);
    actions.push(() => {
      target.focus();
      onTarget(target);
    });
  } else {
    buttons.push(strings.inNewWindow);
    actions.push(() => createDsWindow(onTarget));
  }
  if (sourceWindow !== null) {
    const source = sourceWindow;
    buttons.push(strings.inThisWindow);
    actions.push(() => onTarget(source));
  }
  buttons.push(t("main.buttons.cancel"));
  const options = {
    type: "question" as const,
    title: strings.title,
    message: strings.message,
    detail: strings.detail,
    buttons: buttons,
    defaultId: 0,
    cancelId: buttons.length - 1,
    icon: WINDOW_ICON
  };
  const result =
    sourceWindow !== null ? dialog.showMessageBoxSync(sourceWindow, options) : dialog.showMessageBoxSync(options);
  if (result < actions.length) actions[result]();
}

/**
 * Opens files new files without merging. Routes requests to a new or existing
 * window while recommending a DS layout for FIRST DS logs.
 */
function openFilesSmart(files: string[], sourceWindow: BrowserWindow | null) {
  const hubAlive = (window: BrowserWindow | null): window is BrowserWindow =>
    window !== null && !window.isDestroyed() && hubWindows.includes(window);
  if (sourceWindow !== null && !hubAlive(sourceWindow)) sourceWindow = null;

  if (files.length !== 1 || !isDsLog(files[0])) {
    if (sourceWindow !== null) {
      sendMessage(sourceWindow, "open-files", { files: files, merge: false });
    } else {
      const window = createHubWindow();
      window.webContents.once("dom-ready", () => sendMessage(window, "open-files", { files: files, merge: false }));
    }
    return;
  }

  routeToDsWindow(sourceWindow, (window) => sendMessage(window, "open-files", { files: files, merge: false }), {
    title: t("main.logs.openDsLogTitle"),
    message: t("main.logs.openDsLogQuery"),
    detail: t("main.logs.openDsLogDetail"),
    inDsWindow: t("main.logs.openDsInDsWindow"),
    inNewWindow: t("main.logs.openDsInNewWindow"),
    inThisWindow: t("main.logs.openDsInThisWindow")
  });
}

/**
 * Connects live to the Driver Station, recommending a DS layout.
 */
function connectDsSmart(sourceWindow: BrowserWindow | null) {
  routeToDsWindow(sourceWindow, (window) => sendMessage(window, "start-live", "ds"), {
    title: t("main.logs.connectDsTitle"),
    message: t("main.logs.connectDsQuery"),
    detail: t("main.logs.openDsLogDetail"),
    inDsWindow: t("main.logs.connectDsInDsWindow"),
    inNewWindow: t("main.logs.connectDsInNewWindow"),
    inThisWindow: t("main.logs.connectDsInThisWindow")
  });
}

// APPLICATION EVENTS

function checkForUpdate(alwaysPrompt: boolean) {
  updateChecker.check().then(() => {
    hubWindows.forEach((window) => {
      sendMessage(window, "show-update-button", updateChecker.getShouldPrompt());
    });
    if (alwaysPrompt) {
      updateChecker.showPrompt();
    }
  });
}

// Set locale
function getLocale(prefs: Preferences | null = null): string {
  if (prefs === null && fs.existsSync(PREFS_FILENAME)) {
    prefs = DEFAULT_PREFS;
    mergePreferences(prefs, jsonfile.readFileSync(PREFS_FILENAME));
  }
  if (prefs !== null && prefs.language !== "") {
    return prefs.language;
  }
  return getBestLanguage(app.getPreferredSystemLanguages());
}
let lang = getLocale();
app.commandLine.appendSwitch("lang", lang);
ipcMain.on("get-locale", (event) => {
  event.returnValue = lang;
});

// "unsafe-eval" is required in the hub for protobufjs
process.env["ELECTRON_DISABLE_SECURITY_WARNINGS"] = "true";

// Silence unhandled promise rejections
process.on("unhandledRejection", () => {});

// Set WM_CLASS for Linux
if (process.platform === "linux") {
  if (DISTRIBUTION === Distribution.WPILib) {
    app.setName("AdvantageScope (WPILib)");
  } else {
    app.setName("AdvantageScope");
  }
}

app.whenReady().then(async () => {
  t = setupI18n(lang);

  // Check preferences and set theme
  let prefs = DEFAULT_PREFS;
  if (process.platform === "linux") {
    prefs.theme = "light";
  }
  if (!fs.existsSync(PREFS_FILENAME)) {
    jsonfile.writeFileSync(PREFS_FILENAME, prefs);
    nativeTheme.themeSource = prefs.theme;
  } else {
    mergePreferences(prefs, jsonfile.readFileSync(PREFS_FILENAME));
    if (prefs.userAssetsFolder !== null && !fs.existsSync(prefs.userAssetsFolder)) {
      prefs.userAssetsFolder = null;
    }
    jsonfile.writeFileSync(PREFS_FILENAME, prefs);
    nativeTheme.themeSource = prefs.theme;
  }

  // Load assets
  createAssetFolders(lang);
  startAssetDownloadLoop(async () => {
    advantageScopeAssets = await loadAssets();
    sendAssets();
  });
  setInterval(async () => {
    // Periodically load assets in case they are updated
    advantageScopeAssets = await loadAssets();
    sendAssets();
  }, 5000);
  advantageScopeAssets = await loadAssets();

  // Start owlet download
  startOwletDownloadLoop();

  // Create menu and windows
  setupMenu();
  let applicationState = stateTracker.getSavedApplicationState();
  let targetWindow: BrowserWindow | null = null;
  if (applicationState === null || applicationState.hubs.length === 0) {
    targetWindow = createHubWindow();
  } else {
    applicationState.hubs.forEach((hubState, index) => {
      let hubWindow = createHubWindow(hubState);
      if (index === 0) targetWindow = hubWindow;
    });
    applicationState.satellites.forEach((satelliteState) => {
      createSatellite({ state: satelliteState });
    });
  }

  // Check for file path given as argument
  let fileArgs = process.argv.filter(
    (x) =>
      x.endsWith(".wpilog") ||
      x.endsWith(".wpilogxz") ||
      x.endsWith(".rlog") ||
      x.endsWith(".hoot") ||
      x.endsWith(".revlog") ||
      x.endsWith(".log") ||
      x.endsWith(".csv") ||
      x.endsWith(".dslog") ||
      x.endsWith(".dsevents")
  );
  if (fileArgs.length > 0) {
    firstOpenPath = fileArgs[0];
  }

  // Open file if exists
  if (firstOpenPath !== null && targetWindow !== null) {
    targetWindow.webContents.once("dom-ready", () => {
      openFilesSmart([firstOpenPath!], targetWindow!);
    });
  }

  // Create new window if activated while none exist
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createHubWindow();
  });

  // Check for update and show button on hub windows (but don't prompt)
  if (DISTRIBUTION === Distribution.FRC6328) {
    checkForUpdate(false);
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// macOS only, Linux & Windows start a new process and pass the file as an argument
app.on("open-file", (_, path) => {
  if (app.isReady()) {
    if (isDsLog(path)) {
      openFilesSmart([path], hubWindows.length > 0 ? hubWindows[0] : null);
      return;
    }
    // Already running, create a new window
    let window = createHubWindow();
    window.webContents.once("dom-ready", () => {
      sendMessage(window, "open-files", { files: [path], merge: false });
    });
  } else {
    // Not running yet, open in first window
    firstOpenPath = path;
  }
});

// Monitor for AdvantageKit path input
if (fs.existsSync(AKIT_PATH_INPUT)) {
  fs.unlinkSync(AKIT_PATH_INPUT);
}
setInterval(() => {
  if (fs.existsSync(AKIT_PATH_INPUT)) {
    fs.readFile(AKIT_PATH_INPUT, "utf8", (error, path) => {
      if (error !== null) return;
      fs.unlinkSync(AKIT_PATH_INPUT);
      if (hubWindows.length > 0) {
        hubWindows[0].focus();
        openFilesSmart([path.trim()], hubWindows[0]);
      }
    });
  }
}, AKIT_PATH_INPUT_PERIOD);

// Clean up files on quit
app.on("quit", () => {
  fs.unlink(AKIT_PATH_OUTPUT, () => {});
  VideoProcessor.cleanup();
});

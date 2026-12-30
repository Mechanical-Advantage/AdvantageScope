// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { TFunction } from "i18next";
import TinyPopupMenu, { MenuItem, Submenu } from "tiny-popup-menu";
import WorkerManager from "../../hub/WorkerManager";
import { getBestLanguage, setupI18n, translateHTML } from "../../i18n/i18n";
import { AdvantageScopeAssets } from "../../shared/AdvantageScopeAssets";
import {
  BUILD_DATE,
  COPYRIGHT,
  Distribution,
  DISTRIBUTION,
  formatVersion,
  LITE_VERSION
} from "../../shared/buildConstants";
import ButtonRect from "../../shared/ButtonRect";
import { ensureThemeContrast } from "../../shared/Colors";
import { Field2dCameraMode } from "../../shared/Field2dCameraMode";
import { HubState } from "../../shared/HubState";
import { KeyboardUtil } from "../../shared/KeyboardUtil";
import LineGraphFilter from "../../shared/LineGraphFilter";
import { LOCALIZATION_FEEDBACK_FORMS } from "../../shared/LocalizationFeedbackForms";
import NamedMessage from "../../shared/NamedMessage";
import Preferences, {
  DEFAULT_PREFS,
  DEFAULT_PREFS_LITEDS,
  getLiveModeName,
  LITE_ALLOWED_LIVE_MODES,
  LiveMode,
  mergePreferences
} from "../../shared/Preferences";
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
import {
  getAllTabTypes,
  getDefaultTabTitle,
  getTabAccelerator,
  getTabIcon,
  LITE_COMPATIBLE_TABS
} from "../../shared/TabType";
import { Units } from "../../shared/units";
import {
  createUUID,
  DS_LOG_HEADER_LENGTH,
  getDocsUrl,
  getWpilibDocsUrl,
  isDarkTheme,
  isDsLogHeader
} from "../../shared/util";
import { GITHUB_REPOSITORY } from "../github";
import { loadAssets } from "./assetLoader";
import { isAlpha, isBeta, isBetaExpired, isBetaWelcomeComplete, saveBetaWelcomeComplete } from "./betaUtil";
import { fetchDsForceEnglish, watchDsForceEnglish } from "./dsInterface";
import { getDefaultDsLayout } from "./dsLayout";
import { LocalStorageKeys } from "./localStorageKeys";

let HUB_FRAME: HTMLIFrameElement;
let POPUP_FRAME: HTMLIFrameElement;
let POINTER_BLOCK: HTMLElement;
let TOO_SMALL_WARNING: HTMLElement;
let MOBILE_WARNING: HTMLElement;
let MENU_ANCHOR: HTMLElement;

let lang = "en-US";
let isRtl = false;
let dsForceEnglish = false;
let isLanguagePromptOpen = false;
let hubPort: MessagePort | null = null;
const dsForceEnglishPromise = DISTRIBUTION === Distribution.LiteDS ? fetchDsForceEnglish() : Promise.resolve(false);

// Global variables
declare global {
  interface Window {
    t: TFunction;
    lang: string;
    checkServerBuildId?: (force?: boolean) => Promise<boolean>;
  }
}

let popupMenu = new TinyPopupMenu();
let assetsPromise: Promise<AdvantageScopeAssets>;
let downloadInterval: number | null = null;
let popupRequiresForceClose = false;
let popupResizeObserver: ResizeObserver | null = null;
let isReloading = false;
let localFiles: Map<string, File> = new Map();

// Set up locale
function getLocale(prefs: Preferences | null = null): string {
  if (DISTRIBUTION === Distribution.LiteDS && dsForceEnglish) {
    return "en-US";
  }
  if (prefs === null) {
    prefs = Object.assign({}, DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS);
    let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
    if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
  }
  if (prefs !== null && prefs.language !== "") {
    return prefs.language;
  }
  return getBestLanguage(navigator.languages || (navigator.language ? [navigator.language] : []));
}

function initLocale() {
  lang = getLocale();
  if (DISTRIBUTION === Distribution.LiteDS) {
    let lastLang = localStorage.getItem(LocalStorageKeys.LAST_LANG);
    if (lastLang !== null && lastLang !== lang) {
      // Reset layout so default DS tab names are updated for the new language
      localStorage.removeItem(LocalStorageKeys.STATE);
    }
    localStorage.setItem(LocalStorageKeys.LAST_LANG, lang);
  }
  isRtl = false;
  window.t = setupI18n(lang);
  window.lang = lang;
  document.documentElement.lang = lang;
  translateHTML(document, t);

  // Set up RTL layout
  try {
    const locale = new Intl.Locale(lang) as any;
    const direction = locale.textInfo
      ? locale.textInfo.direction
      : locale.getTextInfo
        ? locale.getTextInfo().direction
        : undefined;
    if (direction === "rtl") {
      isRtl = true;
    }
  } catch (e) {}
  document.documentElement.dir = isRtl ? "rtl" : "ltr";
  localStorage.setItem(LocalStorageKeys.DIRECTION, document.documentElement.dir);
}

// Set up theme
function getTheme(prefs: Preferences | null = null): "light" | "dark" | "system" {
  if (prefs === null) {
    prefs = Object.assign({}, DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS);
    let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
    if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
  }
  return prefs.theme;
}

let currentTheme: "light" | "dark" | "system" = getTheme();
const darkThemeMedia = window.matchMedia("(prefers-color-scheme: dark)");

function isDarkThemeEnabled(): boolean {
  return currentTheme === "dark" || (currentTheme === "system" && darkThemeMedia.matches);
}

function applyTheme(theme?: "light" | "dark" | "system") {
  if (theme !== undefined) {
    currentTheme = theme;
    localStorage.setItem(LocalStorageKeys.THEME, theme);
  }
  const isDark = isDarkThemeEnabled();
  document.documentElement.classList.toggle("dark", isDark);
  HUB_FRAME?.contentDocument?.documentElement?.classList.toggle("dark", isDark);
  POPUP_FRAME?.contentDocument?.documentElement?.classList.toggle("dark", isDark);
}

applyTheme(currentTheme);
darkThemeMedia.addEventListener("change", () => applyTheme());

/**
 * Open a new popup menu
 * @param rect The rectangle for the button
 * @param items The menu items to include
 */
function openMenu(rect: ButtonRect, items: (MenuItem | Submenu | "-")[]) {
  MENU_ANCHOR.style.left = rect.x.toString() + "px";
  MENU_ANCHOR.style.top = rect.y.toString() + "px";
  MENU_ANCHOR.style.width = rect.width.toString() + "px";
  MENU_ANCHOR.style.height = rect.height.toString() + "px";
  MENU_ANCHOR.onclick = (event) => {
    popupMenu.open({
      event: event,
      position: rect.y + rect.height / 2 > window.innerHeight / 2 ? "top" : "bottom",
      menuItems: items
    });
  };
  MENU_ANCHOR.click();
}
let pointerDownOnBlock = false;
window.addEventListener("resize", () => popupMenu.close());
popupMenu.on("open", () => {
  pointerDownOnBlock = false;
  POINTER_BLOCK.hidden = false;
});
popupMenu.on("close", () => {
  pointerDownOnBlock = false;
  POINTER_BLOCK.hidden = true;
});

/**
 * Open a new popup window with a message port
 * @param path The path to the HTML of the popup page
 * @param size The dimensions of the popup
 * @param type Whether the dimensions are fixed pixel values or percentages
 * @param messageCallback Callback for incoming messages
 * @returns The message port for outgoing messages
 */
function openPopupWindow(
  path: string,
  size: [number, number | "auto"],
  type: "pixels" | "percent",
  messageCallback?: (message: NamedMessage | any, port: MessagePort) => void,
  requireForceClose = false
): Promise<MessagePort> {
  return new Promise((resolve) => {
    popupRequiresForceClose = requireForceClose;

    if (downloadInterval !== null) {
      window.clearInterval(downloadInterval);
    }
    if (popupResizeObserver !== null) {
      popupResizeObserver.disconnect();
      popupResizeObserver = null;
    }

    const isAutoHeight = size[1] === "auto";
    POPUP_FRAME.style.width = size[0].toString() + (type === "pixels" ? "px" : "%");
    POPUP_FRAME.style.height = isAutoHeight ? "1px" : size[1].toString() + (type === "pixels" ? "px" : "%");
    POPUP_FRAME.style.maxHeight = isAutoHeight ? "85vh" : "";
    POPUP_FRAME.onload = () => {
      if (POPUP_FRAME.contentDocument?.documentElement) {
        POPUP_FRAME.contentDocument.documentElement.lang = lang;
        POPUP_FRAME.contentDocument.documentElement.dir = isRtl ? "rtl" : "ltr";
        POPUP_FRAME.contentDocument.documentElement.classList.toggle("dark", isDarkThemeEnabled());
      }
      if (isAutoHeight) {
        POPUP_FRAME.style.visibility = "hidden";
      }
      POPUP_FRAME.hidden = false;
      HUB_FRAME.classList.add("background");
      if (POPUP_FRAME.contentWindow) {
        (POPUP_FRAME.contentWindow as any).t = window.t;
        translateHTML(POPUP_FRAME.contentWindow.document, window.t);
      }

      // Set up message ports
      const channel = new MessageChannel();
      POPUP_FRAME.contentWindow?.postMessage("port", "*", [channel.port1]);
      if (messageCallback !== undefined) {
        channel.port2.addEventListener("message", (event) => {
          messageCallback(event.data, channel.port2);
        });
      }
      channel.port2.start();
      resolve(channel.port2);

      // Close events
      if (!requireForceClose) {
        window.onclick = () => closePopupWindow();
        POPUP_FRAME.contentWindow?.addEventListener(
          "keydown",
          (event) => {
            if (event.code === "Escape") {
              closePopupWindow();
            } else {
              processKeydown(event as KeyboardEvent);
            }
          },
          { capture: true }
        );
      }

      if (isAutoHeight) {
        const doc = POPUP_FRAME.contentDocument;
        const updateHeight = () => {
          if (!doc?.body || POPUP_FRAME.hidden) return;
          const height = Math.ceil(doc.body.getBoundingClientRect().height);
          if (height > 0) {
            POPUP_FRAME.style.height = height.toString() + "px";
          }
        };
        const reveal = () => {
          if (!doc?.body || POPUP_FRAME.hidden) return;
          updateHeight();
          popupResizeObserver = new ResizeObserver(updateHeight);
          popupResizeObserver.observe(doc.body);
          POPUP_FRAME.style.visibility = "";
          POPUP_FRAME.contentWindow?.focus();
        };
        const fontsReady = doc?.fonts?.ready ?? Promise.resolve();
        fontsReady.then(() => {
          requestAnimationFrame(() => {
            requestAnimationFrame(reveal);
          });
        });
      } else {
        POPUP_FRAME.contentWindow?.focus();
      }
    };
    POPUP_FRAME.src = path;
  });
}

/** Close any open popup windows */
function closePopupWindow(forceClose = false) {
  if (popupRequiresForceClose && !forceClose) return;
  if (popupResizeObserver !== null) {
    popupResizeObserver.disconnect();
    popupResizeObserver = null;
  }
  window.onclick = null;
  POPUP_FRAME.onload = null;
  POPUP_FRAME.style.visibility = "";
  POPUP_FRAME.style.maxHeight = "";
  POPUP_FRAME.hidden = true;
  POPUP_FRAME.src = "";
  HUB_FRAME.classList.remove("background");
  window.focus();
  if (downloadInterval !== null) {
    window.clearInterval(downloadInterval);
  }
}

/** Clears any "log" URL query parameters without reloading the page. */
function clearLogUrlParams() {
  const url = new URL(window.location.href);
  if (url.searchParams.has("log")) {
    url.searchParams.delete("log");
    window.history.replaceState(null, "", url.toString());
  }
}

/**
 * Sends a message to a port.
 * @param window The window target
 * @param name The name of the message
 * @param data Arbitrary data to include
 * @returns Whether the operation was successful
 */
function sendMessage(port: MessagePort | null, name: string, data?: any): boolean {
  try {
    port?.postMessage({ name: name, data: data });
  } catch (e) {
    return false;
  }
  return true;
}

/** Opens a popup window for source list help. */
function openSourceListHelp(config: SourceListConfig) {
  openPopupWindow("www/sourceListHelp.html", [30, 65], "percent").then((port) => {
    sendMessage(port, "set-config", config);
  });
}

/** Opens a popup window for preferences. */
function openPreferences() {
  openPopupWindow("www/preferences.html", [400, "auto"], "pixels", (message) => {
    // Check if language has changed
    let newLang = getLocale(message);
    let reload = false;
    if (newLang !== lang) {
      if (confirm(t("main.language.reloadLite", { lng: newLang }) + "\n\n" + t("main.language.reloadLite"))) {
        reload = true;
      } else {
        return;
      }
    }

    // Update preferences
    closePopupWindow();
    applyTheme(message.theme);
    sendMessage(hubPort, "set-preferences", message);
    localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(message));

    // Reload if needed
    if (reload) {
      location.reload();
    }
  }).then((port) => {
    let prefs = DEFAULT_PREFS;
    let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
    if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
    port.postMessage({ platform: "lite", prefs: prefs });
  });
}

/** Opens a popup window for downloading logs. */
function openDownload() {
  openPopupWindow("www/download.html", [35, 65], "percent", (message, port) => {
    switch ((message as NamedMessage).name) {
      case "start":
        let path: string = message.data.path;
        let updateList = async () => {
          let response: Response;
          try {
            response = await fetch(new URL(`logs?folder=${encodeURIComponent(path)}`, window.location.href), {
              cache: "no-store"
            });
          } catch (e) {
            sendMessage(port, "show-error", "Fetch failed");
            return;
          }
          if (!response.ok) {
            if (response.status === 404) {
              sendMessage(port, "show-error", "No such file");
            } else {
              sendMessage(port, "show-error", response.statusText);
            }
          } else {
            sendMessage(port, "set-list", await response.json());
          }
        };
        updateList();
        downloadInterval = window.setInterval(() => updateList(), 3000);
        break;

      case "close":
        closePopupWindow();
        break;

      case "save":
        closePopupWindow();
        clearLogUrlParams();
        sendMessage(hubPort, "open-files", { files: message.data, merge: false });
        break;
    }
  }).then((port) => {
    let prefs = DEFAULT_PREFS;
    let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
    if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
    sendMessage(port, "set-platform", "lite");
    sendMessage(port, "set-preferences", prefs);
  });
}

/** Opens a popup window for uploading assets. */
async function openUploadAsset() {
  let port = await openPopupWindow("www/uploadAsset.html", [360, "auto"], "pixels", async () => {
    closePopupWindow();
    sendMessage(hubPort, "set-assets", await loadAssets());
  });
  port.postMessage(null);
}

async function initHub() {
  // Set up document attributes
  if (HUB_FRAME.contentDocument?.documentElement) {
    HUB_FRAME.contentDocument.documentElement.lang = lang;
    HUB_FRAME.contentDocument.documentElement.dir = isRtl ? "rtl" : "ltr";
    HUB_FRAME.contentDocument.documentElement.classList.toggle("dark", isDarkThemeEnabled());
  }

  // Create message ports
  const channel = new MessageChannel();
  HUB_FRAME.contentWindow?.postMessage("port", "*", [channel.port1]);
  hubPort = channel.port2;
  hubPort.addEventListener("message", (event) => {
    handleHubMessage(event.data);
  });
  hubPort.start();

  // Propagate the hub's title to the parent tab
  const hubTitleElement = HUB_FRAME.contentDocument?.querySelector("title");
  if (hubTitleElement) {
    const syncTitle = () => {
      if (hubTitleElement.textContent) document.title = hubTitleElement.textContent;
    };
    new MutationObserver(syncTitle).observe(hubTitleElement, {
      childList: true,
      characterData: true,
      subtree: true
    });
    syncTitle();
  }

  // Set up locale
  if (HUB_FRAME.contentWindow) {
    (HUB_FRAME.contentWindow as any).t = window.t;
    (HUB_FRAME.contentWindow as any).lang = window.lang;
    translateHTML(HUB_FRAME.contentWindow.document, window.t);
  }

  // Init messages
  sendMessage(hubPort, "set-version", {
    platform: "lite",
    platformRelease: "",
    platformArch: "",
    appVersion: LITE_VERSION
  });
  sendMessage(hubPort, "show-feedback-button", isBeta());
  let prefs = DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS;
  let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
  if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
  sendMessage(hubPort, "set-preferences", prefs);
  sendMessage(hubPort, "set-assets", await assetsPromise);
  let typeMemory = localStorage.getItem(LocalStorageKeys.TYPE_MEMORY);
  if (typeMemory !== null) sendMessage(hubPort, "restore-type-memory", JSON.parse(typeMemory));
  let state: HubState | null = null;
  let stateStr = localStorage.getItem(LocalStorageKeys.STATE);
  if (stateStr !== null) {
    state = JSON.parse(stateStr);
  } else if (DISTRIBUTION === Distribution.LiteDS) {
    state = getDefaultDsLayout();
  }
  if (state !== null) sendMessage(hubPort, "restore-state", state);
  sendMessage(hubPort, "show-when-ready");

  // Open log files specified in URL parameters, or start live mode
  const logFiles = new URLSearchParams(window.location.search)
    .getAll("log")
    .filter((name) => name.length > 0 && !name.includes("/") && !name.includes("\\") && !name.includes(".."));
  if (logFiles.length > 0) {
    sendMessage(hubPort, "open-files", { files: logFiles, merge: false });
  } else {
    sendMessage(hubPort, "start-live", DISTRIBUTION === Distribution.LiteDS ? "ds" : "robot");
  }

  // Add cursor event handlers
  HUB_FRAME.contentWindow?.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });
  HUB_FRAME.contentWindow?.addEventListener("mousedown", (event) => {
    if (
      event.target !== null &&
      typeof event.target === "object" &&
      "tagName" in event.target &&
      typeof event.target.tagName === "string" &&
      (event.target.tagName.toLowerCase() === "input" || event.target.tagName.toLowerCase() === "select")
    ) {
      // Input, allow propagation
      return;
    }
    event.preventDefault();
    const activeElement = HUB_FRAME.contentDocument?.activeElement;
    if (
      activeElement !== null &&
      activeElement !== undefined &&
      "tagName" in activeElement &&
      typeof activeElement.tagName === "string" &&
      activeElement.tagName.toLowerCase() === "iframe"
    ) {
      (activeElement as HTMLElement).blur();
    }
    HUB_FRAME.contentWindow?.focus();
  });
  HUB_FRAME.contentWindow?.addEventListener("mousemove", (event) => event.preventDefault());

  // Add key handling event
  HUB_FRAME.contentWindow?.addEventListener("keydown", (event) => processKeydown(event as KeyboardEvent), {
    capture: true
  });

  // Forward keyboard shortcuts from nested iframes (e.g., documentation)
  const attachedIframeDocuments = new WeakSet<Document>();
  const attachIframeKeydown = (iframe: HTMLIFrameElement) => {
    try {
      const contentDocument = iframe.contentDocument;
      const contentWindow = iframe.contentWindow;
      if (contentDocument && contentWindow && !attachedIframeDocuments.has(contentDocument)) {
        attachedIframeDocuments.add(contentDocument);
        contentWindow.addEventListener("keydown", (event) => processKeydown(event as KeyboardEvent), {
          capture: true
        });
      }
    } catch {
      // Cross-origin iframe
    }
  };
  HUB_FRAME.contentDocument?.querySelectorAll("iframe").forEach((iframe) => {
    attachIframeKeydown(iframe);
  });
  HUB_FRAME.contentDocument?.addEventListener(
    "load",
    (event) => {
      const target = event.target;
      if (
        target !== null &&
        typeof target === "object" &&
        "tagName" in target &&
        typeof target.tagName === "string" &&
        target.tagName.toLowerCase() === "iframe"
      ) {
        attachIframeKeydown(target as HTMLIFrameElement);
      }
    },
    { capture: true }
  );
}

async function handleHubMessage(message: NamedMessage) {
  switch (message.name) {
    case "show":
      HUB_FRAME.style.opacity = "100%";
      break;

    case "open-files-request":
      if (DISTRIBUTION === Distribution.LiteDS) {
        const files: File[] = message.data.files;
        if (files.length === 0) break;

        let allDsLogs = true;
        for (const file of files) {
          if (!file.name.endsWith(".wpilog")) {
            allDsLogs = false;
            break;
          }
          try {
            const header = new Uint8Array(await file.slice(0, DS_LOG_HEADER_LENGTH).arrayBuffer());
            if (!isDsLogHeader(header)) {
              allDsLogs = false;
              break;
            }
          } catch {
            allDsLogs = false;
            break;
          }
        }

        if (!allDsLogs) {
          window.alert(t("main.logs.nonDsLogLiteDs"));
          break;
        }

        const virtualPaths = files.map((file) => {
          const virtualPath = `local/${createUUID()}/${file.name}`;
          localFiles.set(virtualPath, file);
          return virtualPath;
        });
        clearLogUrlParams();
        sendMessage(hubPort, "open-files", { files: virtualPaths, merge: false });
      }
      break;

    case "alert":
    case "error":
      window.alert(message.data.content);
      break;

    case "save-state":
      if (isReloading) break;
      localStorage.setItem(LocalStorageKeys.STATE, JSON.stringify(message.data));
      localStorage.setItem(LocalStorageKeys.SIDEBAR_WIDTH, JSON.stringify(message.data.sidebar.width));
      break;

    case "save-type-memory":
      let typeMemoryRaw = localStorage.getItem(LocalStorageKeys.TYPE_MEMORY);
      let typeMemory: SourceListTypeMemory = typeMemoryRaw === null ? {} : JSON.parse(typeMemoryRaw);
      let originalTypeMemoryStr = JSON.stringify(typeMemory);
      Object.entries(message.data as SourceListTypeMemory).forEach(([memoryId, fields]) => {
        if (memoryId in typeMemory) {
          typeMemory[memoryId] = { ...typeMemory[memoryId], ...fields };
        } else {
          typeMemory[memoryId] = fields;
        }
      });
      let newTypeMemoryStr = JSON.stringify(typeMemory);
      if ((typeMemoryRaw === null || originalTypeMemoryStr) !== newTypeMemoryStr) {
        localStorage.setItem(LocalStorageKeys.TYPE_MEMORY, JSON.stringify(typeMemory));
      }
      break;

    case "update-preferences":
      {
        let prefs = DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS;
        let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
        if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
        mergePreferences(prefs, message.data);
        applyTheme(prefs.theme);
        localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(prefs));
        sendMessage(hubPort, "set-preferences", prefs);
      }
      break;

    case "open-feedback":
      if (lang !== "en-US") {
        window.open(LOCALIZATION_FEEDBACK_FORMS[lang], "_blank");
      } else {
        window.open("https://github.com/" + GITHUB_REPOSITORY + "/issues/new/choose", "_blank");
      }
      break;

    case "frc-coordinate-system-warning":
      {
        let prefs = Object.assign({}, DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS);
        let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
        if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
        if (prefs.skipFRCCoordinateSystemWarning) return;
        if (confirm(window.t("main.coordinateSystem.legacyFrcDetail"))) {
          prefs.skipFRCCoordinateSystemWarning = true;
          localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(prefs));
          sendMessage(hubPort, "set-preferences", prefs);
        }
      }
      break;

    case "ftc-coordinate-system-warning":
      {
        let prefs = Object.assign({}, DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS);
        let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
        if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
        if (prefs.skipFTCCoordinateSystemWarning) return;
        if (confirm(window.t("main.coordinateSystem.systemcoreFtcDetail"))) {
          prefs.skipFTCCoordinateSystemWarning = true;
          localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(prefs));
          sendMessage(hubPort, "set-preferences", prefs);
        }
      }
      break;

    case "nt4-akit-detected-warning":
      {
        let prefs = Object.assign({}, DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS);
        let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
        if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
        if (prefs.skipAkitModeWarning) return;
        if (confirm(window.t("hub.live.nt4AkitDetectedContent"))) {
          prefs.liveMode = "nt4-akit";
          localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(prefs));
          sendMessage(hubPort, "set-preferences", prefs);
          sendMessage(hubPort, "start-live", message.data.sourceType);
        }
      }
      break;

    case "nt4-no-fields-warning":
      {
        if (confirm(window.t("hub.live.nt4NoFieldsContent"))) {
          let prefs = Object.assign({}, DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS);
          let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
          if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
          prefs.liveMode = "nt4";
          localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(prefs));
          sendMessage(hubPort, "set-preferences", prefs);
          sendMessage(hubPort, "start-live", message.data.sourceType);
        }
      }
      break;

    case "historical-start":
      {
        const uuid: string = message.data.uuid;
        const path: string = message.data.path;

        if (localFiles.has(path)) {
          const file = localFiles.get(path)!;
          localFiles.delete(path);
          try {
            const array = new Uint8Array(await file.arrayBuffer());
            sendMessage(hubPort, "historical-data", {
              files: [array],
              error: null,
              uuid: uuid
            });
          } catch {
            sendMessage(hubPort, "historical-data", {
              files: [null],
              error: null,
              uuid: uuid
            });
          }
          break;
        }

        let extension = path.split(".").pop();
        if (extension === "hoot" || extension === "revlog") {
          sendMessage(hubPort, "historical-data", {
            files: [null],
            error: window.t("main.logs.unsupportedFormatLite"),
            uuid: uuid
          });
          break;
        }

        let prefs = Object.assign({}, DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS);
        let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
        if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));

        let response: Response;
        try {
          response = await fetch(
            new URL(
              `logs/${encodeURIComponent(path)}?folder=${encodeURIComponent(prefs.remotePath)}`,
              window.location.href
            ),
            {
              cache: "no-store"
            }
          );
        } catch (e) {
          sendMessage(hubPort, "historical-data", {
            files: [null],
            error: null,
            uuid: uuid
          });
          break;
        }
        if (!response.ok) {
          sendMessage(hubPort, "historical-data", {
            files: [null],
            error: null,
            uuid: uuid
          });
          break;
        }
        let buffer = await response.arrayBuffer();
        let array = new Uint8Array(buffer);
        let error: string | null = null;
        if (extension === "wpilogxz") {
          array = await WorkerManager.request("bundles/xzWorker.js", array, (progress) => {
            sendMessage(hubPort, "historical-progress", {
              uuid: uuid,
              progress: progress
            });
          });
          if (array.length === 0) error = window.t("main.logs.decompressFailed");
        }

        sendMessage(hubPort, "historical-data", {
          files: [array],
          error: error,
          uuid: uuid
        });
      }
      break;

    case "historical-start-raw":
      {
        const uuid: string = message.data.uuid;
        const extension: string = message.data.extension;

        if (extension === "hoot" || extension === "revlog") {
          sendMessage(hubPort, "historical-data", {
            files: [null],
            error: window.t("main.logs.unsupportedFormatLite"),
            uuid: uuid
          });
        } else if (extension === "wpilogxz") {
          const decompressed = await WorkerManager.request("bundles/xzWorker.js", message.data.data, (progress) => {
            sendMessage(hubPort, "historical-progress", {
              uuid: uuid,
              progress: progress
            });
          });
          sendMessage(hubPort, "historical-data", {
            files: [decompressed],
            error: decompressed.length === 0 ? window.t("main.logs.decompressFailed") : null,
            uuid: uuid
          });
        } else {
          sendMessage(hubPort, "historical-data", {
            files: [message.data.data],
            error: null,
            uuid: uuid
          });
        }
      }
      break;

    case "open-link":
      window.open(message.data, "_blank");
      break;

    case "ask-open-sidebar-context-menu":
      {
        const relatedKeys: string[] = message.data.relatedKeys ?? [];
        const relatedIsTreePath: boolean = message.data.relatedIsTreePath ?? false;
        if (relatedKeys.length > 0) {
          let menuItems: (MenuItem | Submenu | "-")[] = [];
          if (relatedKeys.length === 1) {
            menuItems.push({
              content: t("menu.sidebar.jumpToField", { key: relatedKeys[0] }),
              callback() {
                sendMessage(hubPort, "sidebar-jump-to-field", {
                  key: relatedKeys[0],
                  isTreePath: relatedIsTreePath
                });
              }
            });
          } else {
            menuItems.push({
              content: t("menu.sidebar.jumpToRelated"),
              items: relatedKeys.map((relatedKey) => {
                return {
                  content: relatedKey,
                  callback() {
                    sendMessage(hubPort, "sidebar-jump-to-field", {
                      key: relatedKey,
                      isTreePath: relatedIsTreePath
                    });
                  }
                };
              })
            });
          }
          if (message.data.fullKey !== null && message.data.fullKey !== undefined) {
            const allKeys: string[] = [message.data.fullKey, ...relatedKeys];
            menuItems.push({
              content: t("menu.sidebar.selectAllRelated", { count: allKeys.length }),
              callback() {
                sendMessage(hubPort, "sidebar-select-fields", allKeys);
              }
            });
          }
          openMenu(
            {
              x: Math.round(message.data.position[0]),
              y: Math.round(message.data.position[1]),
              width: 0,
              height: 0
            },
            menuItems
          );
        }
      }
      break;

    case "ask-open-tuning-context-menu":
      break;

    case "open-app-menu":
      {
        let menuItems: (MenuItem | Submenu | "-")[] = [];
        const modifier = KeyboardUtil.isMac() ? "⌘" : t("menu.keys.ctrl");
        switch (message.data.index) {
          case 0:
            {
              // App menu
              let prefs = Object.assign(
                {},
                DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS
              );
              let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
              if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
              menuItems = [
                {
                  content: t("menu.app.aboutAppLite"),
                  callback() {
                    let detailLines: string[] = [];
                    detailLines.push("Version: " + formatVersion(LITE_VERSION));
                    detailLines.push(
                      "Distribution: " + (DISTRIBUTION === Distribution.Lite ? "Lite" : "Lite (Driver Station)")
                    );
                    detailLines.push("Build Date: " + BUILD_DATE);
                    detailLines.push("Language: " + lang);
                    detailLines.push("User Agent: " + navigator.userAgent);
                    let detail = detailLines.join("\n");
                    window.alert("======= AdvantageScope Lite =======\n" + COPYRIGHT + "\n\n" + detail);
                  }
                },
                ...(DISTRIBUTION === Distribution.LiteDS
                  ? [
                      {
                        content: t("menu.app.setLanguage"),
                        items: dsForceEnglish
                          ? [
                              {
                                content: t("menu.app.forceEnglishNote"),
                                className: "disabled"
                              }
                            ]
                          : [
                              { name: t("preferences.languageSystemDefault"), value: "" },
                              { name: "English (US)", value: "en-US" },
                              { name: "Español (Latinoamérica)", value: "es-419" },
                              { name: "Français", value: "fr" },
                              { name: "Nederlands", value: "nl" },
                              { name: "Português (Brasil)", value: "pt-BR" },
                              { name: "Românǎ", value: "ro" },
                              { name: "Türkçe", value: "tr" },
                              { name: "Русский", value: "ru" },
                              { name: "Қазақ тілі", value: "kk" },
                              { name: "עִברִית", value: "he" },
                              { name: "العربية", value: "ar" },
                              { name: "हिन्दी", value: "hi" },
                              { name: "简体中文", value: "zh-CN" },
                              { name: "繁體中文", value: "zh-TW" }
                            ].map((langOpt) => {
                              let isSelected = prefs.language === langOpt.value;
                              return {
                                content: (isSelected ? "\u2714 " : "") + langOpt.name,
                                callback() {
                                  let newPrefs = Object.assign({}, prefs);
                                  newPrefs.language = langOpt.value;
                                  let newLang = getLocale(newPrefs);
                                  let reload = false;
                                  if (newLang !== lang) {
                                    if (
                                      confirm(
                                        t("main.language.reloadResetLite", { lng: newLang }) +
                                          "\n\n" +
                                          t("main.language.reloadResetLite")
                                      )
                                    ) {
                                      reload = true;
                                    } else {
                                      return;
                                    }
                                  }
                                  localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(newPrefs));
                                  sendMessage(hubPort, "set-preferences", newPrefs);
                                  if (reload) {
                                    // Reset layout so the tab names are updated for the new language
                                    isReloading = true;
                                    localStorage.removeItem(LocalStorageKeys.STATE);
                                    location.reload();
                                  }
                                }
                              };
                            })
                      }
                    ]
                  : [
                      {
                        content: t("menu.app.preferencesShortcut", { shortcut: `\u21e7 ${modifier} ,` }),
                        callback() {
                          openPreferences();
                        }
                      }
                    ]),
                {
                  content: t("menu.app.licenses"),
                  callback() {
                    openPopupWindow("www/licenses.html", [50, 75], "percent");
                  }
                }
              ];
            }
            break;

          case 1:
            {
              // File menu
              let prefs = Object.assign(
                {},
                DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS
              );
              let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
              if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));
              menuItems = [
                {
                  content: t("menu.file.openLog", { shortcut: `\u21e7 ${modifier} O` }),
                  callback() {
                    openDownload();
                  }
                },
                {
                  content: t("menu.file.connectRobotShortcut", { shortcut: `${modifier} K` }),
                  callback() {
                    clearLogUrlParams();
                    sendMessage(hubPort, "start-live", DISTRIBUTION === Distribution.LiteDS ? "ds" : "robot");
                  }
                },
                ...(DISTRIBUTION === Distribution.LiteDS
                  ? []
                  : [
                      {
                        content: t("menu.app.setLiveMode"),
                        items: LITE_ALLOWED_LIVE_MODES.map((liveMode: LiveMode) => {
                          return {
                            content: (prefs.liveMode === liveMode ? "\u2714 " : "") + getLiveModeName(liveMode),
                            callback() {
                              prefs.liveMode = liveMode;
                              localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(prefs));
                              sendMessage(hubPort, "set-preferences", prefs);
                              clearLogUrlParams();
                              sendMessage(hubPort, "start-live", "robot");
                            }
                          };
                        })
                      },
                      {
                        content: t("uploadAsset.menuTitle"),
                        callback() {
                          openUploadAsset();
                        }
                      }
                    ])
              ];
            }
            break;

          case 2:
            // View menu
            menuItems = [
              {
                content: t("menu.lineGraph.zoomEnabledShortcut", { shortcut: `${modifier} \\ ` }),
                callback() {
                  sendMessage(hubPort, "zoom-enabled");
                }
              },
              "-",
              {
                content: t("menu.view.toggleSidebarShortcut", { shortcut: `${modifier} . ` }),
                callback() {
                  sendMessage(hubPort, "toggle-sidebar");
                }
              },
              {
                content: t("menu.view.toggleControlsShortcut", { shortcut: `${modifier} / ` }),
                callback() {
                  sendMessage(hubPort, "toggle-controls");
                }
              }
            ];
            break;

          case 3:
            // Tabs menu
            menuItems = [
              {
                content: t("menu.tabs.newTab"),
                items: getAllTabTypes()
                  .slice(1)
                  .filter((tabType) => LITE_COMPATIBLE_TABS.includes(tabType))
                  .map((tabType) => {
                    return {
                      content: t("menu.tabs.tabShortcut", {
                        tab: `${getTabIcon(tabType)} ${getDefaultTabTitle(tabType)}`,
                        shortcut: getTabAccelerator(tabType).replace(
                          "Alt+",
                          KeyboardUtil.isMac() ? "⌥ " : `${t("menu.keys.alt")}+`
                        )
                      }),
                      callback() {
                        sendMessage(hubPort, "new-tab", tabType);
                      }
                    };
                  })
              },
              ...((DISTRIBUTION === Distribution.LiteDS
                ? [
                    {
                      content: t("menu.view.resetLayout"),
                      callback() {
                        sendMessage(hubPort, "restore-state", getDefaultDsLayout());
                      }
                    }
                  ]
                : []) as (MenuItem | Submenu | "-")[]),
              "-",
              {
                content: t("menu.tabs.prevTabShortcut", { shortcut: `${modifier} \u2190` }),
                callback() {
                  sendMessage(hubPort, "move-tab", -1);
                }
              },
              {
                content: t("menu.tabs.nextTabShortcut", { shortcut: `${modifier} \u2192` }),
                callback() {
                  sendMessage(hubPort, "move-tab", 1);
                }
              },
              "-",
              {
                content: t("menu.tabs.shiftLeftShortcut", { shortcut: `${modifier} [` }),
                callback() {
                  sendMessage(hubPort, "shift-tab", -1);
                }
              },
              {
                content: t("menu.tabs.shiftRightShortcut", { shortcut: `${modifier} ]` }),
                callback() {
                  sendMessage(hubPort, "shift-tab", 1);
                }
              },
              "-",
              {
                content: t("menu.tabs.closeTabShortcut", { shortcut: `${modifier} E` }),
                callback() {
                  sendMessage(hubPort, "close-tab", false);
                }
              }
            ];
            break;

          case 5:
            // Help menu
            menuItems = [
              {
                content: t("menu.help.reportProblem"),
                callback() {
                  window.open("https://github.com/" + GITHUB_REPOSITORY + "/issues", "_blank");
                }
              },
              {
                content: t("menu.help.contactUs"),
                callback() {
                  window.open("mailto:software@team6328.org");
                }
              },
              {
                content: t("menu.help.githubRepo"),
                callback() {
                  window.open("https://github.com/" + GITHUB_REPOSITORY, "_blank");
                }
              },
              ...((DISTRIBUTION === Distribution.LiteDS
                ? [
                    // Add additional documentation links for the DS distribution (AdvantageScope docs are not bundled)
                    "-",
                    {
                      content: t("menu.help.advantagescopeDocs"),
                      callback() {
                        window.open(getDocsUrl("https://docs.advantagescope.org", window.lang), "_blank");
                      }
                    },
                    {
                      content: t("menu.help.dsDocs"),
                      callback() {
                        window.open("https://github.com/wpilibsuite/FirstDriverStation-Public", "_blank");
                      }
                    }
                  ]
                : []) as (MenuItem | Submenu | "-")[]),
              {
                content: t("menu.help.wpilibDocs"),
                callback() {
                  window.open(getWpilibDocsUrl("https://docs.wpilib.org", window.lang), "_blank");
                }
              },
              ...((DISTRIBUTION === Distribution.LiteDS ? ["-"] : []) as (MenuItem | Submenu | "-")[]),
              {
                content: t("menu.help.littletonRobotics"),
                callback() {
                  window.open("https://littletonrobotics.org", "_blank");
                }
              }
            ];
            break;
        }
        const rect: ButtonRect = message.data.rect;
        openMenu(rect, menuItems);
      }
      break;

    case "close-app-menu":
      popupMenu.close();
      break;

    case "ask-playback-options":
      let menuItems: (MenuItem | Submenu | "-")[] = [];
      Array(0.25, 0.5, 1, 1.5, 2, 4, 8).forEach((value) => {
        menuItems.push({
          content: (value === message.data.speed ? "\u2714 " : "") + value.toLocaleString(lang, { style: "percent" }),
          callback() {
            sendMessage(hubPort, "set-playback-options", { speed: value, looping: message.data.looping });
          }
        });
      });
      menuItems.push("-");
      menuItems.push({
        content: (message.data.looping ? "\u2714 " : "") + t("menu.view.loopVisible"),
        callback() {
          sendMessage(hubPort, "set-playback-options", { speed: message.data.speed, looping: !message.data.looping });
        }
      });
      openMenu(message.data.rect, menuItems);
      break;

    case "ask-new-tab":
      openMenu(
        message.data,
        getAllTabTypes()
          .slice(1)
          .filter((tabType) => LITE_COMPATIBLE_TABS.includes(tabType))
          .map((tabType) => {
            return {
              content: t("menu.tabs.tabShortcut", {
                tab: `${getTabIcon(tabType)} ${getDefaultTabTitle(tabType)}`,
                shortcut: getTabAccelerator(tabType).replace(
                  "Alt+",
                  KeyboardUtil.isMac() ? "⌥ " : `${t("menu.keys.alt")}+`
                )
              }),
              callback() {
                sendMessage(hubPort, "new-tab", tabType);
              }
            };
          })
      );
      break;

    case "source-list-type-prompt":
      {
        let uuid: string = message.data.uuid;
        let config: SourceListConfig = message.data.config;
        let state: SourceListItemState = message.data.state;
        let parentKey: string | undefined = message.data.parentKey;
        let rect: ButtonRect = message.data.rect;
        let menuItems: (MenuItem | Submenu | "-")[] = [];

        let respond = () => {
          sendMessage(hubPort, "source-list-type-response", {
            uuid: uuid,
            state: state
          });
        };

        // Make colorred text
        let getStyle = (value: string): string => {
          if (value.startsWith("#")) {
            return `color: ${ensureThemeContrast(value, isDarkTheme())};`;
          } else {
            return "";
          }
        };

        let prefix = getSourceListPrefix(config.title);

        // Add options
        let currentTypeConfig = config.types.find((typeConfig) => typeConfig.key === state.type)!;
        if (currentTypeConfig.options.length === 1) {
          let optionConfig = currentTypeConfig.options[0];
          optionConfig.values.forEach((valueKey, index) => {
            menuItems.push({
              content:
                (valueKey === state.options[optionConfig.key] ? "\u2714 " : "") +
                (optionConfig.titles && optionConfig.titles[index]
                  ? optionConfig.titles[index]!
                  : tValue(prefix, currentTypeConfig.key, optionConfig.key, valueKey)),
              style: getStyle(valueKey),
              callback() {
                state.options[optionConfig.key] = valueKey;
                respond();
              }
            });
          });
        } else {
          currentTypeConfig.options.forEach((optionConfig) => {
            menuItems.push({
              content: tOption(prefix, currentTypeConfig.key, optionConfig.key),
              items: optionConfig.values.map((valueKey, index) => {
                return {
                  content:
                    (valueKey === state.options[optionConfig.key] ? "\u2714 " : "") +
                    (optionConfig.titles && optionConfig.titles[index]
                      ? optionConfig.titles[index]!
                      : tValue(prefix, currentTypeConfig.key, optionConfig.key, valueKey)),
                  style: getStyle(valueKey),
                  callback() {
                    state.options[optionConfig.key] = valueKey;
                    respond();
                  }
                };
              })
            });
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
          if (menuItems.length > 0) {
            menuItems.push("-");
          }
          validTypes.forEach((typeConfig) => {
            let current = state.type === typeConfig.key;
            let optionConfig = current
              ? undefined
              : typeConfig.options.find((optionConfig) => optionConfig.key === typeConfig.initialSelectionOption);
            if (optionConfig === undefined) {
              menuItems.push({
                content: (current ? "\u2714 " : "") + (typeConfig.title ?? tType(prefix, typeConfig.key)),
                callback() {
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
              });
            } else {
              menuItems.push({
                content: (current ? "\u2714 " : "") + (typeConfig.title ?? tType(prefix, typeConfig.key)),
                items: optionConfig.values.map((valueKey, index) => {
                  return {
                    content:
                      optionConfig.titles && optionConfig.titles[index]
                        ? optionConfig.titles[index]!
                        : tValue(prefix, typeConfig.key, optionConfig.key, valueKey),
                    style: getStyle(valueKey),
                    callback() {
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
                })
              });
            }
          });
        }

        let canShowInSidebar: boolean = message.data.canShowInSidebar ?? false;
        let relatedReplaceKeys: string[] = message.data.relatedReplaceKeys ?? [];
        let relatedAddKeys: string[] = message.data.relatedAddKeys ?? [];
        if (canShowInSidebar || relatedReplaceKeys.length > 0 || relatedAddKeys.length > 0) {
          if (menuItems.length > 0) {
            menuItems.push("-");
          }
          if (canShowInSidebar) {
            menuItems.push({
              content: t("menu.sourceList.showInSidebar"),
              callback() {
                sendMessage(hubPort, "sidebar-jump-to-field", {
                  key: state.logKey,
                  isTreePath: false
                });
              }
            });
          }
          let respondRelated = (action: "replace" | "add", keys: string[]) => {
            sendMessage(hubPort, "source-list-related-response", {
              uuid: uuid,
              action: action,
              keys: keys
            });
          };
          if (relatedReplaceKeys.length === 1) {
            menuItems.push({
              content: t("menu.sourceList.replaceWithField", { key: relatedReplaceKeys[0] }),
              callback() {
                respondRelated("replace", [relatedReplaceKeys[0]]);
              }
            });
          } else if (relatedReplaceKeys.length > 1) {
            menuItems.push({
              content: t("menu.sourceList.replaceWithRelated"),
              items: relatedReplaceKeys.map((key) => {
                return {
                  content: key,
                  callback() {
                    respondRelated("replace", [key]);
                  }
                };
              })
            });
          }
          if (relatedAddKeys.length === 1) {
            menuItems.push({
              content: t("menu.sourceList.addField", { key: relatedAddKeys[0] }),
              callback() {
                respondRelated("add", [relatedAddKeys[0]]);
              }
            });
          } else if (relatedAddKeys.length > 1) {
            menuItems.push({
              content: t("menu.sourceList.addRelated"),
              items: [
                {
                  content: t("menu.sourceList.addAllRelated", { count: relatedAddKeys.length }),
                  callback() {
                    respondRelated("add", relatedAddKeys);
                  }
                },
                ...relatedAddKeys.map((key) => {
                  return {
                    content: key,
                    callback() {
                      respondRelated("add", [key]);
                    }
                  };
                })
              ]
            });
          }
        }

        if (menuItems.length === 0) {
          menuItems.push({
            content: t("menu.help.noOptions"),
            className: "disabled"
          });
        }

        menuItems.push("-");
        menuItems.push({
          content: t("menu.help.heading"),
          callback() {
            openSourceListHelp(config);
          }
        });
        openMenu(rect, menuItems);
      }
      break;

    case "console-field-prompt":
      {
        let uuid: string = message.data.uuid;
        let key: string = message.data.key;
        let canShowInSidebar: boolean = message.data.canShowInSidebar ?? false;
        let relatedReplaceKeys: string[] = message.data.relatedReplaceKeys ?? [];
        let position: [number, number] = message.data.position;
        let menuItems: (MenuItem | Submenu | "-")[] = [];

        if (canShowInSidebar) {
          menuItems.push({
            content: t("menu.sourceList.showInSidebar"),
            callback() {
              sendMessage(hubPort, "sidebar-jump-to-field", {
                key: key,
                isTreePath: false
              });
            }
          });
        }
        let respond = (newKey: string) => {
          sendMessage(hubPort, "console-field-response", {
            uuid: uuid,
            key: newKey
          });
        };
        if (relatedReplaceKeys.length === 1) {
          menuItems.push({
            content: t("menu.sourceList.replaceWithField", { key: relatedReplaceKeys[0] }),
            callback() {
              respond(relatedReplaceKeys[0]);
            }
          });
        } else if (relatedReplaceKeys.length > 1) {
          menuItems.push({
            content: t("menu.sourceList.replaceWithRelated"),
            items: relatedReplaceKeys.map((relatedKey) => {
              return {
                content: relatedKey,
                callback() {
                  respond(relatedKey);
                }
              };
            })
          });
        }
        if (menuItems.length === 0) {
          menuItems.push({
            content: t("menu.help.noOptions"),
            className: "disabled"
          });
        }
        openMenu(
          {
            x: Math.round(position[0]),
            y: Math.round(position[1]),
            width: 0,
            height: 0
          },
          menuItems
        );
      }
      break;

    case "source-list-clear-prompt":
      openMenu(message.data.rect, [
        {
          content: t("menu.sidebar.clearAll"),
          callback() {
            sendMessage(hubPort, "source-list-clear-response", {
              uuid: message.data.uuid
            });
          }
        }
      ]);

      break;

    case "source-list-help":
      openSourceListHelp(message.data);
      break;

    case "ask-edit-axis":
      {
        let legend: string = message.data.legend;
        const menuItems: (MenuItem | Submenu | "-")[] = [];

        if (legend === "discrete") {
          let showRobotMode: boolean = message.data.showRobotMode;
          // Discrete controls
          menuItems.push({
            content: (showRobotMode ? "\u2714 " : "") + t("menu.view.showRobotMode"),
            callback() {
              sendMessage(hubPort, "set-robot-mode-visible", { showRobotMode: !showRobotMode });
            }
          });
        } else {
          // Left and right controls
          let lockedRange: [number, number] | null = message.data.lockedRange;
          let autoUnitGroup: string | "none" | "inconsistent" = message.data.autoUnitGroup;
          let autoUnitSelected: string | null = message.data.autoUnitSelected;
          let autoUnitDefault: string | null = message.data.autoUnitDefault;
          let unitConversion: Units.UIUnitOptions = message.data.unitConversion;
          let filter: LineGraphFilter = message.data.filter;

          menuItems.push({
            content: (lockedRange !== null ? "\u2714 " : "") + t("menu.lineGraph.lockAxis"),
            callback() {
              sendMessage(hubPort, "edit-axis", {
                legend: legend,
                lockedRange: lockedRange === null ? [null, null] : null,
                unitConversion: unitConversion,
                filter: filter
              });
            }
          });
          menuItems.push({
            content: t("menu.lineGraph.editRange"),
            className: lockedRange !== null ? "" : "disabled",
            async callback() {
              let port = await openPopupWindow("www/editRange.html", [300, "auto"], "pixels", (message) => {
                closePopupWindow();
                sendMessage(hubPort, "edit-axis", {
                  legend: legend,
                  lockedRange: message,
                  unitConversion: unitConversion,
                  filter: filter
                });
              });
              port.postMessage(lockedRange);
            }
          });
          menuItems.push("-");
          let updateRecents = (newUnitConversion: Units.UnitConversionPreset) => {
            let newUnitConversionStr = JSON.stringify(newUnitConversion);
            if (newUnitConversionStr !== JSON.stringify(Units.NoopUnitConversion)) {
              let recentUnitsRaw = localStorage.getItem(LocalStorageKeys.RECENT_UNITS);
              let recentUnits: Units.UnitConversionPreset[] = recentUnitsRaw === null ? [] : JSON.parse(recentUnitsRaw);
              recentUnits = recentUnits.filter((x) => JSON.stringify(x) !== newUnitConversionStr);
              recentUnits.splice(0, 0, newUnitConversion);
              while (recentUnits.length > Units.MAX_RECENT_UNITS) {
                recentUnits.pop();
              }
              localStorage.setItem(LocalStorageKeys.RECENT_UNITS, JSON.stringify(recentUnits));
            }
          };
          switch (autoUnitGroup) {
            case "none":
              menuItems.push({
                content: t("menu.lineGraph.noUnitMetadata"),
                className: "disabled"
              });
              break;

            case "inconsistent":
              menuItems.push({
                content: t("menu.lineGraph.inconsistentUnits"),
                className: "disabled"
              });
              break;

            default:
              Object.keys(Units.UNIT_GROUPS[autoUnitGroup]).forEach((unit) => {
                menuItems.push({
                  content:
                    (autoUnitSelected === unit ? "\u2714 " : "") +
                    (unit === autoUnitDefault
                      ? t("units.defaultLabel", { unit: t(`units.names.${unit}`) })
                      : t(`units.names.${unit}`)),
                  callback() {
                    unitConversion.autoTarget = unit;
                    unitConversion.preset = null;
                    sendMessage(hubPort, "edit-axis", {
                      legend: legend,
                      lockedRange: lockedRange,
                      unitConversion: unitConversion,
                      filter: filter
                    });
                  }
                });
              });
              break;
          }
          let recentUnitsRaw = localStorage.getItem(LocalStorageKeys.RECENT_UNITS);
          let recentUnits: Units.UnitConversionPreset[] = recentUnitsRaw === null ? [] : JSON.parse(recentUnitsRaw);
          menuItems.push({
            content: t("menu.lineGraph.manualUnits"),
            items: [
              {
                content: t("menu.lineGraph.editConversion"),
                async callback() {
                  let port = await openPopupWindow("www/unitConversion.html", [300, "auto"], "pixels", (message) => {
                    closePopupWindow();
                    if (message === null) return;
                    unitConversion.autoTarget = null;
                    unitConversion.preset = message;
                    sendMessage(hubPort, "edit-axis", {
                      legend: legend,
                      lockedRange: lockedRange,
                      unitConversion: unitConversion,
                      filter: filter
                    });
                    updateRecents(unitConversion.preset!);
                  });
                  port.postMessage(unitConversion.preset ?? Units.NoopUnitConversion);
                }
              },

              {
                content: (unitConversion.preset !== null ? "\u2714 " : "") + t("menu.lineGraph.disableAutoUnits"),
                callback() {
                  unitConversion.autoTarget = null;
                  if (unitConversion.preset === null) {
                    unitConversion.preset = Units.NoopUnitConversion;
                  } else {
                    unitConversion.preset = null;
                  }
                  sendMessage(hubPort, "edit-axis", {
                    legend: legend,
                    lockedRange: lockedRange,
                    unitConversion: unitConversion,
                    filter: filter
                  });
                }
              },
              {
                content: t("menu.lineGraph.resetUnits"),
                className:
                  unitConversion.preset !== null &&
                  JSON.stringify(unitConversion.preset) !== JSON.stringify(Units.NoopUnitConversion)
                    ? ""
                    : "disabled",
                callback() {
                  unitConversion.autoTarget = null;
                  unitConversion.preset = Units.NoopUnitConversion;
                  sendMessage(hubPort, "edit-axis", {
                    legend: legend,
                    lockedRange: lockedRange,
                    unitConversion: unitConversion,
                    filter: filter
                  });
                }
              },
              ...(recentUnits.length > 0
                ? [
                    {
                      content: t("menu.file.recentPresetsLite"),
                      className: "disabled"
                    }
                  ]
                : []),
              ...recentUnits.map((preset) => {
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
                  content: label,
                  callback() {
                    unitConversion.autoTarget = null;
                    unitConversion.preset = preset;
                    sendMessage(hubPort, "edit-axis", {
                      legend: legend,
                      lockedRange: lockedRange,
                      unitConversion: unitConversion,
                      filter: filter
                    });
                    updateRecents(preset);
                  }
                };
              })
            ]
          });
          menuItems.push("-");
          menuItems.push({
            content: (filter === LineGraphFilter.Differentiate ? "\u2714 " : "") + t("menu.lineGraph.differentiate"),
            callback() {
              sendMessage(hubPort, "edit-axis", {
                legend: legend,
                lockedRange: lockedRange,
                unitConversion: unitConversion,
                filter: filter === LineGraphFilter.Differentiate ? LineGraphFilter.None : LineGraphFilter.Differentiate
              });
            }
          });
          menuItems.push({
            content: (filter === LineGraphFilter.Integrate ? "\u2714 " : "") + t("menu.lineGraph.integrate"),
            callback() {
              sendMessage(hubPort, "edit-axis", {
                legend: legend,
                lockedRange: lockedRange,
                unitConversion: unitConversion,
                filter: filter === LineGraphFilter.Integrate ? LineGraphFilter.None : LineGraphFilter.Integrate
              });
            }
          });
          menuItems.push("-");
        }

        // Always include help and clear buttons
        menuItems.push({
          content: t("menu.help.heading"),
          callback() {
            openSourceListHelp(message.data.config);
          }
        });
        menuItems.push({
          content: t("menu.sidebar.clearAll"),
          callback() {
            sendMessage(hubPort, "clear-axis", legend);
          }
        });
        const rect: ButtonRect = message.data.rect;
        openMenu(rect, menuItems);
      }
      break;

    case "ask-rename-tab":
      {
        const rect = message.data.rect;
        openMenu(rect, [
          {
            content: t("menu.tabs.renameTab"),

            async callback() {
              let port = await openPopupWindow("www/renameTab.html", [300, "auto"], "pixels", (renameMessage) => {
                closePopupWindow();
                const newName: string = renameMessage;
                sendMessage(hubPort, "rename-tab", {
                  index: message.data.index,
                  name: newName
                });
              });
              port.postMessage(message.data.name);
            }
          }
        ]);
      }
      break;

    case "ask-3d-camera":
      {
        let position: [number, number] = message.data.position;
        let options: string[] = message.data.options;
        let selectedIndex: number = message.data.selectedIndex;
        let fov: number = message.data.fov;
        let isFTC: boolean = message.data.isFTC;

        let menuItems: (MenuItem | Submenu | "-")[] = [
          {
            content: (selectedIndex === -1 ? "\u2714 " : "") + t("menu.field3d.orbitField"),
            callback() {
              sendMessage(hubPort, "set-3d-camera", -1);
            }
          },
          {
            content: (selectedIndex === -2 ? "\u2714 " : "") + t("menu.field3d.orbitRobot"),
            callback() {
              sendMessage(hubPort, "set-3d-camera", -2);
            }
          },
          {
            content: isFTC ? t("menu.field3d.driverView") : t("menu.field3d.driverStation"),
            items: isFTC
              ? [
                  {
                    content: (selectedIndex === -4 ? "\u2714 " : "") + t("menu.field3d.blueLeft"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -4);
                    }
                  },
                  {
                    content: (selectedIndex === -5 ? "\u2714 " : "") + t("menu.field3d.blueRight"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -5);
                    }
                  },
                  {
                    content: (selectedIndex === -6 ? "\u2714 " : "") + t("menu.field3d.redLeft"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -6);
                    }
                  },
                  {
                    content: (selectedIndex === -7 ? "\u2714 " : "") + t("menu.field3d.redRight"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -7);
                    }
                  }
                ]
              : [
                  {
                    content: (selectedIndex === -3 ? "\u2714 " : "") + t("menu.field3d.auto"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -3);
                    }
                  },
                  {
                    content: (selectedIndex === -4 ? "\u2714 " : "") + t("menu.field3d.blue1"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -4);
                    }
                  },
                  {
                    content: (selectedIndex === -5 ? "\u2714 " : "") + t("menu.field3d.blue2"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -5);
                    }
                  },
                  {
                    content: (selectedIndex === -6 ? "\u2714 " : "") + t("menu.field3d.blue3"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -6);
                    }
                  },
                  {
                    content: (selectedIndex === -7 ? "\u2714 " : "") + t("menu.field3d.red1"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -7);
                    }
                  },
                  {
                    content: (selectedIndex === -8 ? "\u2714 " : "") + t("menu.field3d.red2"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -8);
                    }
                  },
                  {
                    content: (selectedIndex === -9 ? "\u2714 " : "") + t("menu.field3d.red3"),
                    callback() {
                      sendMessage(hubPort, "set-3d-camera", -9);
                    }
                  }
                ]
          },
          {
            content: t("menu.field3d.setFov"),
            async callback() {
              let port = await openPopupWindow("www/editFov.html", [300, "auto"], "pixels", (message) => {
                closePopupWindow();
                sendMessage(hubPort, "edit-fov", message);
              });
              port.postMessage(fov);
            }
          }
        ];
        if (options.length > 0) {
          menuItems.push("-");
        }
        options.forEach((option, index) => {
          menuItems.push({
            content: (index === selectedIndex ? "\u2714 " : "") + option,
            callback() {
              sendMessage(hubPort, "set-3d-camera", index);
            }
          });
        });
        openMenu({ x: position[0], y: position[1], width: 0, height: 0 }, menuItems);
      }
      break;

    case "ask-2d-camera":
      {
        let position: [number, number] = message.data.position;
        let selectedIndex: Field2dCameraMode = message.data.selectedIndex;
        let menuItems: (MenuItem | Submenu | "-")[] = [
          {
            content: (selectedIndex === Field2dCameraMode.Unlocked ? "\u2714 " : "") + t("menu.field2d.unlocked"),
            callback() {
              sendMessage(hubPort, "set-2d-camera", Field2dCameraMode.Unlocked);
            }
          },
          {
            content: (selectedIndex === Field2dCameraMode.Robot ? "\u2714 " : "") + t("menu.field2d.lockedRobot"),
            callback() {
              sendMessage(hubPort, "set-2d-camera", Field2dCameraMode.Robot);
            }
          },
          {
            content:
              (selectedIndex === Field2dCameraMode.RobotAndRotation ? "\u2714 " : "") +
              t("menu.field2d.lockedRobotRotation"),
            callback() {
              sendMessage(hubPort, "set-2d-camera", Field2dCameraMode.RobotAndRotation);
            }
          }
        ];
        openMenu({ x: position[0], y: position[1], width: 0, height: 0 }, menuItems);
      }
      break;

    default:
      console.warn("Unknown message from hub", message);
      break;
  }
}

/**
 * Process keyboard shortcuts
 * @param event The event
 * @returns Whether a shortcut was triggered
 */
function processKeydown(event: KeyboardEvent): boolean {
  let triggered = true;
  let modifier = KeyboardUtil.isPrimaryModifier(event);
  if (event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "o")) {
    if (!event.repeat) openDownload();
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "k")) {
    if (!event.repeat) {
      clearLogUrlParams();
      sendMessage(hubPort, "start-live", DISTRIBUTION === Distribution.LiteDS ? "ds" : "robot");
    }
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "\\")) {
    if (!event.repeat) sendMessage(hubPort, "zoom-enabled");
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, ".")) {
    if (!event.repeat) sendMessage(hubPort, "toggle-sidebar");
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "/")) {
    if (!event.repeat) sendMessage(hubPort, "toggle-controls");
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "arrowleft")) {
    sendMessage(hubPort, "move-tab", -1);
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "arrowright")) {
    sendMessage(hubPort, "move-tab", 1);
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "[")) {
    sendMessage(hubPort, "shift-tab", -1);
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "]")) {
    sendMessage(hubPort, "shift-tab", 1);
  } else if (!event.shiftKey && modifier && KeyboardUtil.matchesKey(event, "e")) {
    if (!event.repeat) sendMessage(hubPort, "close-tab", false);
  } else if (
    event.shiftKey &&
    modifier &&
    KeyboardUtil.matchesKey(event, ",") &&
    DISTRIBUTION !== Distribution.LiteDS
  ) {
    if (!event.repeat) openPreferences();
  } else if (!event.shiftKey && !modifier && event.altKey && !event.code.startsWith("Alt")) {
    triggered = false;
    getAllTabTypes()
      .filter((tabType) => LITE_COMPATIBLE_TABS.includes(tabType))
      .forEach((tabType) => {
        let accelerator = getTabAccelerator(tabType).replace("Alt+", "").toLowerCase();
        if (accelerator.length > 0 && KeyboardUtil.matchesKey(event, accelerator)) {
          if (!event.repeat) sendMessage(hubPort, "new-tab", tabType);
          triggered = true;
        }
      });
  } else if (event.code === "Escape") {
    if (!event.repeat) closePopupWindow();
  } else {
    triggered = false;
  }
  if (triggered) {
    event.preventDefault();
  }
  return triggered;
}

// Get elements on page load
window.addEventListener("load", async () => {
  // Check for a newer server build before initializing
  if (await window.checkServerBuildId?.()) return;

  // Initialize locale (awaiting DS force English preference in Lite DS)
  dsForceEnglish = await dsForceEnglishPromise;
  initLocale();

  // Watch for live force English updates from Driver Station
  if (DISTRIBUTION === Distribution.LiteDS) {
    watchDsForceEnglish(
      (newForceEnglish) => {
        if (newForceEnglish === dsForceEnglish) return;
        dsForceEnglish = newForceEnglish;
        let newLang = getLocale();
        if (newLang !== lang && !isReloading && !isLanguagePromptOpen) {
          isLanguagePromptOpen = true;
          let shouldReload = confirm(
            t("main.language.reloadResetLite", { lng: newLang }) + "\n\n" + t("main.language.reloadResetLite")
          );
          isLanguagePromptOpen = false;
          if (shouldReload) {
            isReloading = true;
            localStorage.removeItem(LocalStorageKeys.STATE);
            location.reload();
          }
        }
      },
      () => {
        window.checkServerBuildId?.(true).then((reloading) => {
          if (reloading) isReloading = true;
        });
      }
    );
  }

  // Set tab title
  if (DISTRIBUTION === Distribution.LiteDS) {
    document.title = t("hub.titleLiteDs");
  }

  // Load assets
  assetsPromise = loadAssets();

  // Get HTML elements
  HUB_FRAME = document.getElementsByClassName("hub-frame")[0] as HTMLIFrameElement;
  POPUP_FRAME = document.getElementsByClassName("popup-frame")[0] as HTMLIFrameElement;
  POINTER_BLOCK = document.getElementsByClassName("pointer-block")[0] as HTMLElement;
  TOO_SMALL_WARNING = document.getElementsByClassName("too-small")[0] as HTMLElement;
  MOBILE_WARNING = TOO_SMALL_WARNING.getElementsByClassName("mobile-warning")[0] as HTMLElement;
  MENU_ANCHOR = document.getElementsByClassName("menu-anchor")[0] as HTMLElement;

  // Set up too small warning
  let updateTooSmallWarning = () => {
    TOO_SMALL_WARNING.hidden = window.innerWidth >= 800 && window.innerHeight >= 400;
    let userAgent = navigator.userAgent.toLowerCase();
    MOBILE_WARNING.hidden =
      !userAgent.includes("iphone") && !userAgent.includes("android") && !userAgent.includes("mobile");
  };
  window.addEventListener("resize", () => updateTooSmallWarning());
  updateTooSmallWarning();

  // Set up pointer block
  POINTER_BLOCK.addEventListener("pointerdown", () => {
    pointerDownOnBlock = true;
  });
  POINTER_BLOCK.addEventListener("click", (event) => {
    if (!pointerDownOnBlock) {
      event.stopPropagation();
      return;
    }
    pointerDownOnBlock = false;
    popupMenu.close();
  });

  // Prevent dragging
  document.addEventListener("mousedown", (event) => event.preventDefault());
  document.addEventListener("mousemove", (event) => event.preventDefault());
  document.addEventListener("dragover", (event) => event.preventDefault());
  document.addEventListener("drop", (event) => event.preventDefault());

  // Set up keyboard shortcuts
  window.addEventListener(
    "keydown",
    (event) => {
      if (!processKeydown(event)) {
        HUB_FRAME.contentWindow?.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: event.key,
            code: event.code,
            metaKey: event.metaKey,
            ctrlKey: event.ctrlKey,
            altKey: event.altKey,
            shiftKey: event.shiftKey,
            repeat: event.repeat
          })
        );
      }
    },
    { capture: true }
  );
  window.addEventListener(
    "keyup",
    (event) => {
      HUB_FRAME.contentWindow?.dispatchEvent(
        new KeyboardEvent("keyup", {
          key: event.key,
          code: event.code,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey
        })
      );
    },
    { capture: true }
  );

  // Load hub after locale is initialized
  HUB_FRAME.addEventListener("load", () => {
    initHub();
  });
  HUB_FRAME.src = "www/hub.html";

  // Beta init
  let allowLocalizationPopup = true;
  if (isBeta()) {
    if (isBetaExpired()) {
      allowLocalizationPopup = false;
      if (
        DISTRIBUTION != Distribution.LiteDS &&
        confirm(isAlpha() ? t("main.survey.expiredLiteAlpha") : t("main.survey.expiredLiteBeta"))
      ) {
        // Redirect to Systemcore home page
        location.href = "http://" + location.hostname;
      }
    } else if (!isBetaWelcomeComplete()) {
      if (lang === "en-US") {
        openPopupWindow(
          "www/betaWelcome.html",
          [450, "auto"],
          "pixels",
          () => {
            closePopupWindow(true); // Force close
            saveBetaWelcomeComplete();
          },
          true // Require force close
        ).then((port) => {
          port.postMessage(isAlpha());
        });
      }
    }
  }

  // Localization feedback popup
  let prefs = DISTRIBUTION === Distribution.LiteDS ? DEFAULT_PREFS_LITEDS : DEFAULT_PREFS;
  let prefsRaw = localStorage.getItem(LocalStorageKeys.PREFS);
  if (prefsRaw !== null) mergePreferences(prefs, JSON.parse(prefsRaw));

  if (lang !== "en-US" && !prefs.skipLanguageWarning && allowLocalizationPopup) {
    alert(t("main.language.welcomeDetail"));
    saveBetaWelcomeComplete(); // Mark beta welcome as complete so that the user doesn't get another popup later
    prefs.skipLanguageWarning = true;
    localStorage.setItem(LocalStorageKeys.PREFS, JSON.stringify(prefs));
    sendMessage(hubPort, "set-preferences", prefs);
  }
});

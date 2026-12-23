// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { contextBridge, ipcRenderer, webUtils } from "electron";
import { setupI18n, translateHTML } from "./i18n/i18n";

// Set up locale
const lang = ipcRenderer.sendSync("get-locale");
const t = setupI18n(lang);
contextBridge.exposeInMainWorld("t", t);
contextBridge.exposeInMainWorld("lang", lang);
window.addEventListener("DOMContentLoaded", () => {
  document.documentElement.lang = lang;
  translateHTML(document, t);
});

// Set up RTL layout
let isRtl = false;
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
} catch (e) {
  // Ignore
}
window.addEventListener("DOMContentLoaded", () => {
  document.documentElement.dir = isRtl ? "rtl" : "ltr";
});

// Set up theme
const darkThemeMedia = window.matchMedia("(prefers-color-scheme: dark)");
const updateTheme = () => {
  document.documentElement.classList.toggle("dark", darkThemeMedia.matches);
};
darkThemeMedia.addEventListener("change", updateTheme);
window.addEventListener("DOMContentLoaded", updateTheme);

// Set up communication port
const windowLoaded = new Promise((resolve) => {
  window.onload = resolve;
});
ipcRenderer.on("port", async (event) => {
  await windowLoaded;
  window.postMessage("port", "*", event.ports);
});

// Set up auto height adjustment (for fixed-size windows)
let autoHeightObserver: ResizeObserver | null = null;
ipcRenderer.on("enable-auto-height", async () => {
  await windowLoaded;
  await document.fonts.ready;

  let lastHeight = 0;
  const sendHeight = () => {
    const height = Math.ceil(document.body.getBoundingClientRect().height);
    if (height > 0 && height !== lastHeight) {
      lastHeight = height;
      ipcRenderer.send("set-content-height", height);
    }
  };

  if (autoHeightObserver !== null) {
    autoHeightObserver.disconnect();
    autoHeightObserver = null;
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sendHeight();
      autoHeightObserver = new ResizeObserver(sendHeight);
      autoHeightObserver.observe(document.body);
    });
  });
});

// Set up file path utility
contextBridge.exposeInMainWorld("electron", {
  getFilePath(file: File): string {
    return webUtils.getPathForFile(file);
  }
});

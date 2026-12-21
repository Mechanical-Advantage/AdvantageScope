// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import crypto from "crypto";
import fs from "fs";
import path from "path";

/** Symlinks a path into the Lite output directory, falling back to copying if symlinks are unavailable. */
function linkOrCopy(src, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  try {
    fs.symlinkSync(path.relative(path.dirname(dest), src), dest);
  } catch {
    if (fs.existsSync(src)) {
      fs.cpSync(src, dest, { recursive: true });
    }
  }
}

/**
 * Creates a Rolldown plugin and output path configuration for staging the versioned Lite webroot in `lite/dist/`.
 * @param {{ isDS: boolean }} options
 */
export function createLiteStage({ isDS }) {
  const buildId = crypto.randomBytes(6).toString("hex");
  const distDir = "lite/dist";
  const versionDir = path.join(distDir, "v", buildId);
  const bundlesDir = path.join(versionDir, "bundles");
  let initialized = false;

  const writeIndexHtml = () => {
    const baseAndCheck = `<base href="v/${buildId}/" />
    <script>
      (() => {
        let buildCheckPromise = null;
        window.checkServerBuildId = (force = false) => {
          if (!force && buildCheckPromise) return buildCheckPromise;
          buildCheckPromise = (async () => {
            try {
              const response = await fetch(new URL("build.json", window.location.href), { cache: "no-store" });
              if (!response.ok) return false;
              const data = await response.json();
              if (typeof data?.buildId === "string" && data.buildId !== "${buildId}") {
                const key = "AdvantageScopeLite/reloaded-build";
                if (sessionStorage.getItem(key) !== data.buildId) {
                  sessionStorage.setItem(key, data.buildId);
                  location.reload();
                  return true;
                }
              }
            } catch {}
            return false;
          })();
          return buildCheckPromise;
        };
        window.checkServerBuildId();
      })();
    </script>`;
    const indexHtml = fs
      .readFileSync("lite/static/index.html", "utf-8")
      .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${baseAndCheck}`);
    fs.writeFileSync(path.join(distDir, "index.html"), indexHtml);
  };

  return {
    bundlesDir: bundlesDir + "/",
    plugin: {
      name: "lite-stage",
      buildStart() {
        this.addWatchFile(path.resolve("lite/static/index.html"));
        if (!initialized) {
          initialized = true;
          fs.rmSync(distDir, { recursive: true, force: true });
          fs.mkdirSync(versionDir, { recursive: true });
          fs.writeFileSync(path.join(distDir, "build.json"), JSON.stringify({ buildId }) + "\n");
          if (fs.existsSync("lite/bundledAssets")) {
            linkOrCopy("lite/bundledAssets", path.join(distDir, "bundledAssets"));
          }
          linkOrCopy("www", path.join(versionDir, "www"));
          linkOrCopy("lite/static/icons", path.join(versionDir, "icons"));
          linkOrCopy("lite/static/popups.css", path.join(versionDir, "popups.css"));
          if (!isDS) {
            fs.mkdirSync(path.join(versionDir, "docs"), { recursive: true });
            linkOrCopy("docs/build", path.join(versionDir, "docs", "build"));
          }
        }
        writeIndexHtml();
      },
      writeBundle() {
        for (const file of ["wpilogIndexer.js", "wpilogIndexer.wasm"]) {
          const src = path.join("bundles", file);
          if (fs.existsSync(src)) {
            linkOrCopy(src, path.join(bundlesDir, file));
          }
        }
      }
    }
  };
}

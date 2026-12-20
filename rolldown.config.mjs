// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { getBabelOutputPlugin } from "@rollup/plugin-babel";
import typescript from "@rollup/plugin-typescript";
import yaml from "@rollup/plugin-yaml";
import { execSync } from "child_process";
import fs from "fs";
import { replacePlugin } from "rolldown/plugins";
import { createLiteStage } from "./liteStagePlugin.mjs";

const isWpilib = process.env.ASCOPE_DISTRIBUTION === "WPILIB";
const isDS = process.env.ASCOPE_DISTRIBUTION === "LITEDS";
const isLite = process.env.ASCOPE_DISTRIBUTION === "LITE" || isDS;
const buildType = process.env.ASCOPE_BUILD_TYPE ?? "local";
let commitHash = "unknown";
try {
  commitHash = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
    .toString()
    .trim();
} catch {}
const buildDate = new Date().toISOString();
const packageJson = JSON.parse(
  fs.readFileSync("package.json", {
    encoding: "utf-8"
  })
);
const liteStage = isLite ? createLiteStage({ isDS }) : null;
const licenseHeader =
  "// Copyright (c) 2021-2026 Littleton Robotics\n// http://github.com/Mechanical-Advantage\n//\n// Use of this source code is governed by a BSD\n// license that can be found in the LICENSE file\n// at the resources directory of this application.\n";
const liteI18nLoader =
  "if (typeof window !== 'undefined' && window.parent !== window) { window.t = window.parent.t; window.lang = window.parent.lang; }";

/**
 * @import { RolldownOptions } from "rolldown"
 * @param input {string[]}
 * @param isMain {boolean}
 * @param isXRClient {boolean}
 * @param external {string[]}
 * @returns {RolldownOptions}
 */
function bundle(input, isMain, isXRClient, external = []) {
  return {
    input: input.map((input) => "src/" + input),
    output: {
      dir: liteStage ? liteStage.bundlesDir : "bundles/",
      chunkFileNames: "chunk/[name].js",
      cleanDir: isLite,
      format: isMain ? "cjs" : "es",
      banner: licenseHeader + (isLite && !isMain ? liteI18nLoader : ""),
      comments: false,
      minify: isXRClient || isLite || "dce-only",
      minifyInternalExports: isXRClient || isLite
    },
    context: "this",
    external: external,
    checks: {
      pluginTimings: false
    },
    plugins: [
      typescript(),
      yaml(),
      ...(isXRClient
        ? [
            getBabelOutputPlugin({
              presets: [["@babel/preset-env", { modules: false }]],
              compact: true,
              targets: "iOS 16" // AdvantageScope XR is built for iOS 16
            })
          ]
        : isLite
          ? [
              getBabelOutputPlugin({
                presets: [["@babel/preset-env", { modules: false }]],
                compact: true,
                targets: "> 0.1%, not dead"
              }),
              liteStage.plugin
            ]
          : []),
      replacePlugin(
        {
          __distribution__: isWpilib ? "WPILib" : isDS ? "LiteDS" : isLite ? "Lite" : "FRC6328",
          __version__: packageJson.version,
          __build_date__: buildDate,
          __build_type__: buildType,
          __commit_hash__: commitHash,
          __copyright__: packageJson.build.copyright
        },
        {
          preventAssignment: true
        }
      )
    ],
    onwarn(message, warn) {
      // Hide warnings about protobufjs circular dependencies
      // https://github.com/protobufjs/protobuf.js/issues/1402
      if (message.code === "CIRCULAR_DEPENDENCY") return;
      warn(message);
    }
  };
}

export default (cliArgs) => {
  // Owlet download
  if (cliArgs.configRunOwletDownload === true) {
    return [
      {
        input: "src/runOwletDownload.ts",
        output: {
          file: "runOwletDownload.js",
          format: "cjs"
        },
        context: "this",
        plugins: [typescript()],
        onwarn() {}
      }
    ];
  }

  return [
    // Main bundles (Electron)
    ...(!isLite
      ? [
          bundle(["main/electron/main.ts"], true, false, [
            "electron",
            "fs",
            "jsonfile",
            "net",
            "os",
            "ws",
            "http",
            "path",
            "ssh2",
            "youtube-dl-exec",
            "tesseract.js",
            "@napi-rs/lzma",
            "@napi-rs/lzma/xz",
            "@rev-robotics/revlog-converter"
          ]),
          bundle(["preload.ts"], true, false, ["electron"])
        ]
      : []),

    // App bundles
    bundle(
      [
        ...(isLite ? ["main/lite/main.ts"] : []),
        "hub/hub.ts",
        ...(!isLite ? ["satellite.ts"] : []),

        "editRange.ts",
        "unitConversion.ts",
        "renameTab.ts",
        "sourceListHelp.ts",
        "betaWelcome.ts",
        "licenses.ts",
        "download.ts",
        ...(!isLite ? ["export.ts", "xrControls.ts"] : []),
        ...(!isDS ? ["preferences.ts", "editFov.ts"] : []),
        ...(isLite && !isDS ? ["uploadAsset.ts"] : []),

        "hub/dataSources/wpilog/wpilogWorker.ts",
        ...(isLite ? ["main/lite/xzWorker.ts"] : []),
        ...(!isLite ? ["hub/exportWorker.ts"] : []),
        ...(!isDS
          ? [
              "hub/dataSources/csv/csvWorker.ts",
              "hub/dataSources/rlog/rlogWorker.ts",
              "hub/dataSources/roadrunnerlog/roadRunnerWorker.ts",
              "hub/dataSources/dslog/dsLogWorker.ts",
              "shared/renderers/field3d/workers/loadField.ts",
              "shared/renderers/field3d/workers/loadRobot.ts"
            ]
          : [])
      ],
      false,
      false
    ),

    // XR client
    ...(!isLite ? [bundle(["xrClient/xrClient.ts"], false, true)] : [])
  ];
};

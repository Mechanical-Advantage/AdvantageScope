// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

export enum Distribution {
  FRC6328,
  WPILib,
  Lite,
  LiteDS
}

// @ts-ignore
export const DISTRIBUTION: Distribution = Distribution.__distribution__;
export const IS_LITE: boolean = DISTRIBUTION === Distribution.Lite || DISTRIBUTION === Distribution.LiteDS;
export const LITE_VERSION: string = "__version__"; // Only use for Lite since we can't check if the app is packaged
export const BUILD_DATE: string = "__build_date__";
export const BUILD_TYPE: string = "__build_type__";
export const COMMIT_HASH: string = "__commit_hash__";
export const COPYRIGHT: string = "__copyright__";

/** Formats a packaged version string with its build type and commit hash when applicable. */
export function formatVersion(version: string): string {
  if (BUILD_TYPE === "snapshot") {
    return COMMIT_HASH !== "unknown" ? `${version} (Snapshot, ${COMMIT_HASH})` : `${version} (Snapshot)`;
  }
  if (BUILD_TYPE === "local") {
    return `${version} (Local)`;
  }
  return version;
}

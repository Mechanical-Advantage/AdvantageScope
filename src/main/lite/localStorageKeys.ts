// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { Distribution, DISTRIBUTION, LITE_VERSION } from "../../shared/buildConstants";
import { BETA_CONFIG } from "../betaConfig";

export namespace LocalStorageKeys {
  const PREFIX = DISTRIBUTION === Distribution.LiteDS ? "AdvantageScopeLiteDS/" : "AdvantageScopeLite/";
  export const STATE = PREFIX + LITE_VERSION + "/state";
  export const PREFS = PREFIX + "prefs";
  export const LAST_LANG = PREFIX + "last-lang";
  export const TYPE_MEMORY = PREFIX + "type-memory";
  export const RECENT_UNITS = PREFIX + "recent-units";
  export const BETA_STATE = PREFIX + "beta-" + (BETA_CONFIG === null ? "NA" : BETA_CONFIG.year);
  export const SIDEBAR_WIDTH = "AdvantageScopeLite/sidebar-width"; // Shared with DS lite
  export const DIRECTION = "AdvantageScopeLite/direction"; // Shared with DS lite
  export const THEME = "AdvantageScopeLite/theme"; // Shared with DS lite
}

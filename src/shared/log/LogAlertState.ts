// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { LineGraphRendererCommand_Alert } from "../renderers/LineGraphRenderer";
import Log from "./Log";
import LoggableType from "./LoggableType";
import { getOrDefault } from "./LogUtil";

export type AlertSeverity = "error" | "warning" | "info";

type DSAlertEntry = {
  id: string;
  activeKey: string;
  textKey: string;
  type: AlertSeverity;
};

const LEVEL_TO_SEVERITY: { [level: string]: AlertSeverity } = {
  "0": "error",
  "1": "warning",
  "2": "info"
};

/** Returns all DS alert entries under the given alerts root or group key. */
function getDSAlertEntries(log: Log, baseKey: string): DSAlertEntry[] {
  const prefix = baseKey + "/";
  const isRoot = baseKey === "DS:/Dscomm/Alerts" || baseKey.endsWith("/DS:/Dscomm/Alerts");
  const relativeRegex = isRoot ? /^[^/]+\/([012])\/(.+)\/active$/ : /^([012])\/(.+)\/active$/;
  const entries: DSAlertEntry[] = [];

  log.getFieldKeys().forEach((key) => {
    if (!key.startsWith(prefix) || !key.endsWith("/active")) return;
    const match = key.slice(prefix.length).match(relativeRegex);
    if (match === null) return;
    const severity = LEVEL_TO_SEVERITY[match[1]];
    if (severity === undefined) return;
    entries.push({
      id: match[2],
      activeKey: key,
      textKey: key.slice(0, -"/active".length) + "/text",
      type: severity
    });
  });

  return entries;
}

/** Extracts active alert time spans from DS alert topics for a given severity. */
export function getDSAlertSpans(
  log: Log,
  baseKey: string,
  alertType: AlertSeverity,
  endTime: number
): LineGraphRendererCommand_Alert[] {
  const allAlerts: LineGraphRendererCommand_Alert[] = [];

  getDSAlertEntries(log, baseKey).forEach((entry) => {
    if (entry.type !== alertType) return;
    const activeData = log.getNumber(entry.activeKey, -Infinity, Infinity);
    if (activeData === undefined || activeData.timestamps.length === 0) return;
    const textData = log.getString(entry.textKey, -Infinity, Infinity);

    // Collect sorted unique event timestamps across active and text
    const timestamps = Array.from(
      new Set([...activeData.timestamps, ...(textData !== undefined ? textData.timestamps : [])])
    ).sort((a, b) => a - b);

    let activeIdx = -1;
    let textIdx = -1;
    let isActive = false;
    let currentText: string | null = null;
    let openAlert: LineGraphRendererCommand_Alert | null = null;

    for (let i = 0; i < timestamps.length; i++) {
      const t = timestamps[i];
      while (activeIdx + 1 < activeData.timestamps.length && activeData.timestamps[activeIdx + 1] <= t) {
        activeIdx++;
      }
      if (textData !== undefined) {
        while (textIdx + 1 < textData.timestamps.length && textData.timestamps[textIdx + 1] <= t) {
          textIdx++;
        }
      }

      const nextActive = activeIdx >= 0 && activeData.values[activeIdx] !== 0;
      const nextText = textData !== undefined && textIdx >= 0 ? textData.values[textIdx] : null;

      if (!isActive && nextActive) {
        // Transition inactive -> active
        openAlert = {
          type: alertType,
          text: nextText ?? entry.id,
          range: [t, Infinity]
        };
        allAlerts.push(openAlert);
      } else if (isActive && !nextActive) {
        // Transition active -> inactive
        if (openAlert !== null) {
          openAlert.range[1] = t;
          openAlert = null;
        }
      } else if (isActive && nextActive && openAlert !== null && nextText !== null && nextText !== currentText) {
        // Text updated while active
        if (currentText === null) {
          // Initial text arrived slightly after active flag; update in place
          openAlert.text = nextText;
        } else {
          openAlert.range[1] = t;
          openAlert = {
            type: alertType,
            text: nextText,
            range: [t, Infinity]
          };
          allAlerts.push(openAlert);
        }
      }

      isActive = nextActive;
      currentText = nextText;
    }

    if (openAlert !== null && openAlert.range[1] === Infinity) {
      openAlert.range[1] = endTime;
    }
  });

  return allAlerts;
}

/** Counts active DS alerts at a specific timestamp grouped by severity. */
export function getDSAlertCounts(log: Log, baseKey: string, time: number): Record<AlertSeverity, number> {
  const counts: Record<AlertSeverity, number> = { error: 0, warning: 0, info: 0 };
  getDSAlertEntries(log, baseKey).forEach((entry) => {
    if (getOrDefault(log, entry.activeKey, LoggableType.Number, time, 0) !== 0) {
      counts[entry.type]++;
    }
  });
  return counts;
}

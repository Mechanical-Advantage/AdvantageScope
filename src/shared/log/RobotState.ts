// Copyright (c) 2021-2027 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import MatchInfo, { MatchType } from "../MatchInfo";
import Log from "./Log";
import { applyKeyPrefix, extractMergePrefix, findKey, removeMergePrefix, splitLogKey } from "./LogKeyUtils";
import { getOrDefault } from "./LogUtil";
import { LogValueSetBoolean } from "./LogValueSets";
import LoggableType from "./LoggableType";

export const ENABLED_KEYS = [
  "/DriverStation/Enabled", // AdvantageKit
  "NT:/AdvantageKit/DriverStation/Enabled", // AdvantageKit
  "DS:controlWord/enabled", // DataLog/Phoenix, post-2027
  "DS:enabled", // DataLog, pre-2027
  "DS:/Dscomm/Control/Robot/ControlData/ControlWord/enabled", // FIRST DS
  "/DSLog/Status/DSDisabled", // NI DS
  "RobotEnable", // Phoenix
  "NT:/DriverStation/ControlWord/enabled", // NT, post-2027
  "NT:/FMSInfo/FMSControlData", // NT, pre-2027
  "RUNNING" // Roadrunner
];
export const AUTONOMOUS_KEYS = [
  "/DriverStation/RobotMode", // AdvantageKit, post-2027
  "NT:/AdvantageKit/DriverStation/RobotMode", // AdvantageKit, post-2027
  "/DriverStation/Autonomous", // AdvantageKit, pre-2027
  "NT:/AdvantageKit/DriverStation/Autonomous", // AdvantageKit, pre-2027
  "DS:controlWord/robotMode", // DataLog/Phoenix, post-2027
  "DS:autonomous", // DataLog, pre-2027
  "DS:/Dscomm/Control/Robot/ControlData/ControlWord/robotMode", // FIRST DS
  "/DSLog/Status/DSTeleop", // NI DS
  "RobotMode", // Phoenix
  "NT:/DriverStation/ControlWord/robotMode", // NT, post-2027
  "NT:/FMSInfo/FMSControlData" // NT, pre-2027
];
export const UTILITY_KEYS = [
  "/DriverStation/RobotMode", // AdvantageKit, post-2027
  "NT:/AdvantageKit/DriverStation/RobotMode", // AdvantageKit, post-2027
  "/DriverStation/Test", // AdvantageKit, pre-2027
  "NT:/AdvantageKit/DriverStation/Test", // AdvantageKit, pre-2027
  "DS:controlWord/robotMode", // DataLog/Phoenix, post-2027
  "DS:test", // DataLog, pre-2027
  "DS:/Dscomm/Control/Robot/ControlData/ControlWord/robotMode", // FIRST DS
  "RobotMode", // Phoenix
  "NT:/DriverStation/ControlWord/robotMode", // NT, post-2027
  "NT:/FMSInfo/FMSControlData" // NT, pre-2027
];
export const ALLIANCE_KEYS = [
  "/DriverStation/AllianceStation", // AdvantageKit
  "NT:/AdvantageKit/DriverStation/AllianceStation", // AdvantageKit
  "DS:/Dscomm/Control/Robot/ControlData/ControlWord/allianceStation", // FIRST DS
  "NT:/DriverStation/IsRedAlliance", // NT, post-2027
  "NT:/FMSInfo/IsRedAlliance", // NT, pre-2027
  "DS:allianceStation", // Phoenix
  "AllianceStation" // Phoenix
];
export const DRIVER_STATION_KEYS = [
  "/DriverStation/AllianceStation", // AdvantageKit
  "NT:/AdvantageKit/DriverStation/AllianceStation", // AdvantageKit
  "DS:/Dscomm/Control/Robot/ControlData/ControlWord/allianceStation", // FIRST DS
  "NT:/DriverStation/StationNumber", // NT, post-2027
  "NT:/FMSInfo/StationNumber", // NT, pre-2027
  "DS:allianceStation", // Phoenix
  "AllianceStation" // Phoenix
];
export const SYSTEM_TIME_KEYS = [
  "/SystemStats/EpochTime", // AdvantageKit, post-2027
  "NT:/AdvantageKit/SystemStats/EpochTime", // AdvantageKit, post-2027
  "/SystemStats/EpochTimeMicros", // AdvantageKit, pre-2027
  "NT:/AdvantageKit/SystemStats/EpochTimeMicros", // AdvantageKit, pre-2027
  "systemTime" // DataLog
];
export const AKIT_TIMESTAMP_KEYS = ["/Timestamp", "NT:/AdvantageKit/Timestamp"];
export const METADATA_KEYS = [
  "/Metadata",
  "/RealMetadata",
  "/ReplayMetadata",
  "/Telemetry/Metadata",
  "NT:/Metadata",
  "NT:/Telemetry/Metadata",
  "NT:/AdvantageKit/RealMetadata",
  "NT:/AdvantageKit/ReplayMetadata"
];
export const EVENT_KEYS = [
  "/DriverStation/EventName", // AdvantageKit
  "NT:/AdvantageKit/DriverStation/EventName", // AdvantageKit
  "DS:/Dscomm/Control/Robot/MatchInfo/EventName", // FIRST DS
  "NT:/DriverStation/EventName", // NT, post-2027
  "NT:/FMSInfo/EventName", // NT, pre-2027
  "NT:/Netcomm/Control/MatchInfo/EventName", // Systemcore
  "DS:matchInfo/eventName" // Phoenix
];
export const MATCH_TYPE_KEYS = [
  "/DriverStation/MatchType", // AdvantageKit
  "NT:/AdvantageKit/DriverStation/MatchType", // AdvantageKit
  "DS:/Dscomm/Control/Robot/MatchInfo/MatchType", // FIRST DS
  "NT:/DriverStation/MatchType", // NT, post-2027
  "NT:/FMSInfo/MatchType", // NT, pre-2027
  "NT:/Netcomm/Control/MatchInfo/MatchType", // Systemcore
  "DS:matchInfo/matchType" // Phoenix
];
export const MATCH_NUMBER_KEYS = [
  "/DriverStation/MatchNumber", // AdvantageKit
  "NT:/AdvantageKit/DriverStation/MatchNumber", // AdvantageKit
  "DS:/Dscomm/Control/Robot/MatchInfo/MatchNumber", // FIRST DS
  "NT:/DriverStation/MatchNumber", // NT, post-2027
  "NT:/FMSInfo/MatchNumber", // NT, pre-2027
  "NT:/Netcomm/Control/MatchInfo/MatchNumber", // Systemcore
  "DS:matchInfo/matchNumber" // Phoenix
];
export const PROGRAM_START_TIME_KEYS = [
  "NT:/Robot/ProgramStartTime", // DataLog/NT
  "/Robot/ProgramStartTime", // DataLog/NT
  "DS:/Dscomm/Control/Robot/ControlData" // FIRST DS
];
export const CONSOLE_KEYS = [
  "/RealOutputs/Console", // AdvantageKit
  "NT:/AdvantageKit/RealOutputs/Console", // AdvantageKit
  "/ReplayOutputs/Console", // AdvantageKit
  "NT:/AdvantageKit/ReplayOutputs/Console", // AdvantageKit
  "DS:/Dscomm/Console", // FIRST DS
  "messages" // DataLogManager
];

const METADATA_TREE_PATHS = METADATA_KEYS.map(
  (key) =>
    "/" +
    splitLogKey(key)
      .filter((part) => part.length > 0)
      .join("/")
);

export type RobotMode = "disabled" | "auto" | "teleop" | "utility";
export type RobotStateRange = { start: number; end?: number; mode: RobotMode };

/** Finds the first matching key that indicates enabled state. */
export function getEnabledKey(log: Log): string | undefined {
  return findKey(log, ENABLED_KEYS);
}

/** Finds the AdvantageKit timestamp key that applies to a specific field key, if any. */
export function getAkitTimestampKeyForField(log: Log, fieldKey: string): string | undefined {
  // Determine the root log prefix (longest matching child log prefix, or merge prefix)
  let logPrefix = extractMergePrefix(fieldKey);
  for (const childKey of log.getChildLogKeys()) {
    if (childKey.length > logPrefix.length && fieldKey.startsWith(childKey + "/")) {
      logPrefix = childKey;
    }
  }

  // Determine which AdvantageKit timestamp key matches this field's namespace
  const localKey = fieldKey.slice(logPrefix.length);
  let candidateKey: string | undefined = undefined;
  if (localKey.startsWith("NT:/AdvantageKit/") || localKey.startsWith("/NT:/AdvantageKit/")) {
    candidateKey = applyKeyPrefix(logPrefix, "NT:/AdvantageKit/Timestamp");
  } else if (
    localKey.startsWith("NT:") ||
    localKey.startsWith("/NT:") ||
    localKey.startsWith("DS:") ||
    localKey.startsWith("/DS:")
  ) {
    return undefined;
  } else if (localKey.startsWith("/")) {
    candidateKey = applyKeyPrefix(logPrefix, "/Timestamp");
  }

  if (candidateKey !== undefined && log.getField(candidateKey) !== null) {
    return candidateKey;
  }
  return undefined;
}

/** Retrieves the timestamp when the robot program started. */
export function getProgramStartTime(log: Log): number | null {
  let key = findKey(log, PROGRAM_START_TIME_KEYS);
  if (!key) return null;
  if (key.endsWith("ProgramStartTime")) {
    let data = log.getNumber(key, -Infinity, Infinity);
    if (!data || data.timestamps.length === 0) return null;
    return data.values[data.values.length - 1] / 1e9;
  } else {
    let data = log.getRange(key, -Infinity, Infinity);
    if (!data || data.timestamps.length === 0) return null;
    return data.timestamps[0];
  }
}

/** Retrieves the boolean values representing the robot's enabled state over time. */
export function getEnabledData(log: Log): LogValueSetBoolean | null {
  let enabledKey = getEnabledKey(log);
  if (!enabledKey) return null;
  let enabledData: LogValueSetBoolean | null = null;
  if (enabledKey.endsWith("FMSControlData")) {
    let tempEnabledData = log.getNumber(enabledKey, -Infinity, Infinity);
    if (tempEnabledData && tempEnabledData.timestamps.length > 0) {
      enabledData = {
        timestamps: tempEnabledData.timestamps,
        values: tempEnabledData.values.map((controlWord) => controlWord % 2 === 1)
      };
    }
  } else {
    let tempEnabledData = log.getBoolean(enabledKey, -Infinity, Infinity);
    if (!tempEnabledData || tempEnabledData.timestamps.length === 0) return null;
    enabledData = tempEnabledData;
    if (enabledKey.endsWith("DSDisabled")) {
      enabledData = {
        timestamps: enabledData.timestamps,
        values: enabledData.values.map((value) => !value)
      };
    }
  }
  return enabledData;
}

/** Finds the first matching key that indicates autonomous state. */
export function getAutonomousKey(log: Log): string | undefined {
  return findKey(log, AUTONOMOUS_KEYS);
}

/** Retrieves the boolean values representing the robot's autonomous state over time. */
export function getAutonomousData(log: Log): LogValueSetBoolean | null {
  let autonomousKey = getAutonomousKey(log);
  if (!autonomousKey) return null;
  let autonomousData: LogValueSetBoolean | null = null;
  if (autonomousKey.endsWith("FMSControlData")) {
    let tempAutoData = log.getNumber(autonomousKey, -Infinity, Infinity);
    if (tempAutoData && tempAutoData.timestamps.length > 0) {
      autonomousData = {
        timestamps: tempAutoData.timestamps,
        values: tempAutoData.values.map((controlWord) => ((controlWord >> 1) & 1) !== 0)
      };
    }
  } else if (autonomousKey.toLowerCase().endsWith("robotmode")) {
    let tempAutoData = log.getString(autonomousKey, -Infinity, Infinity);
    if (tempAutoData && tempAutoData.timestamps.length > 0) {
      autonomousData = {
        timestamps: tempAutoData.timestamps,
        values: tempAutoData.values.map((text) => text.toLowerCase() === "autonomous")
      };
    }
  } else {
    let tempAutoData = log.getBoolean(autonomousKey, -Infinity, Infinity);
    if (!tempAutoData || tempAutoData.timestamps.length === 0) return null;
    autonomousData = tempAutoData;
    if (autonomousKey.endsWith("DSTeleop")) {
      autonomousData = {
        timestamps: autonomousData.timestamps,
        values: autonomousData.values.map((value) => !value)
      };
    }
  }
  return autonomousData;
}

/** Finds the first matching key that indicates utility state. */
export function getUtilityKey(log: Log): string | undefined {
  return findKey(log, UTILITY_KEYS);
}

/** Retrieves the boolean values representing the robot's utility state over time. */
export function getUtilityData(log: Log): LogValueSetBoolean | null {
  let utilityKey = getUtilityKey(log);
  if (!utilityKey) return null;
  let utilityData: LogValueSetBoolean | null = null;
  if (utilityKey.endsWith("FMSControlData")) {
    let tempUtilityData = log.getNumber(utilityKey, -Infinity, Infinity);
    if (tempUtilityData && tempUtilityData.timestamps.length > 0) {
      utilityData = {
        timestamps: tempUtilityData.timestamps,
        values: tempUtilityData.values.map((controlWord) => ((controlWord >> 2) & 1) !== 0)
      };
    }
  } else if (utilityKey.toLowerCase().endsWith("robotmode")) {
    let tempUtilityData = log.getString(utilityKey, -Infinity, Infinity);
    if (tempUtilityData && tempUtilityData.timestamps.length > 0) {
      utilityData = {
        timestamps: tempUtilityData.timestamps,
        values: tempUtilityData.values.map((text) => text.toLowerCase() === "utility" || text.toLowerCase() === "test")
      };
    }
  } else {
    let tempUtilityData = log.getBoolean(utilityKey, -Infinity, Infinity);
    if (!tempUtilityData || tempUtilityData.timestamps.length === 0) return null;
    utilityData = tempUtilityData;
  }
  return utilityData;
}

/** Computes contiguous time ranges of robot state (e.g. auto, teleop). */
export function getRobotStateRanges(log: Log): RobotStateRange[] {
  let enabledData = getEnabledData(log);
  let autoData = getAutonomousData(log);
  let utilityData = getUtilityData(log);
  if (enabledData === null) return [];
  if (getAutonomousKey(log) !== undefined && autoData === null) return [];
  if (getUtilityKey(log) !== undefined && utilityData === null) return [];
  if (autoData === null) {
    autoData = {
      timestamps: [],
      values: []
    };
  }
  if (utilityData === null) {
    utilityData = {
      timestamps: [],
      values: []
    };
  }

  // Combine enabled, auto, and utility data
  let allTimestamps = [...enabledData.timestamps, ...autoData.timestamps, ...utilityData.timestamps];
  allTimestamps = [...new Set(allTimestamps)];
  allTimestamps.sort((a, b) => Number(a) - Number(b));
  let combined: { timestamp: number; enabled: boolean; auto: boolean; utility: boolean }[] = [];
  allTimestamps.forEach((timestamp) => {
    let enabled = enabledData!.values.findLast((_, index) => enabledData!.timestamps[index] <= timestamp);
    let auto = autoData!.values.findLast((_, index) => autoData!.timestamps[index] <= timestamp);
    let utility = utilityData!.values.findLast((_, index) => utilityData!.timestamps[index] <= timestamp);
    if (enabled === undefined) enabled = false;
    if (auto === undefined) auto = false;
    if (utility === undefined) utility = false;
    combined.push({
      timestamp: timestamp,
      enabled: enabled,
      auto: auto,
      utility: utility
    });
  });

  // Get ranges
  let ranges: RobotStateRange[] = [];
  combined.forEach((sample, index) => {
    let mode: RobotMode = "disabled";
    if (sample.enabled) {
      if (sample.auto) {
        mode = "auto";
      } else if (sample.utility) {
        mode = "utility";
      } else {
        mode = "teleop";
      }
    }

    let end: number | undefined = undefined;
    if (index < combined.length - 1) {
      end = combined[index + 1].timestamp;
    }

    if (ranges.length > 0 && ranges[ranges.length - 1].mode === mode) {
      ranges[ranges.length - 1].end = end;
    } else {
      ranges.push({
        start: sample.timestamp,
        end: end,
        mode: mode
      });
    }
  });
  return ranges;
}

/** Determines if the robot is on the red alliance at a given time. */
export function getIsRedAlliance(log: Log, time: number): boolean {
  let allianceKey = findKey(log, ALLIANCE_KEYS);
  if (!allianceKey) return false;

  if (allianceKey.endsWith("DriverStation/AllianceStation")) {
    // Integer value (station) from AdvantageKit
    let tempAllianceData = log.getNumber(allianceKey, time, time);
    if (tempAllianceData && tempAllianceData.values.length > 0) {
      return (
        tempAllianceData.values[tempAllianceData.values.length - 1] <= 3 &&
        tempAllianceData.values[tempAllianceData.values.length - 1] > 0
      );
    }
  } else if (allianceKey.endsWith("AllianceStation") || allianceKey.endsWith("allianceStation")) {
    // String value (station) from Phoenix
    let tempAllianceData = log.getString(allianceKey, time, time);
    if (tempAllianceData && tempAllianceData.values.length > 0) {
      return tempAllianceData.values[tempAllianceData.values.length - 1].startsWith("Red");
    }
  } else {
    // Boolean value from NT
    let tempAllianceData = log.getBoolean(allianceKey, time, time);
    if (tempAllianceData && tempAllianceData.values.length > 0) {
      return tempAllianceData.values[tempAllianceData.values.length - 1];
    }
  }

  return false;
}

/** Determines the driver station number at a given time. */
export function getDriverStation(log: Log, time: number): number {
  let dsKey = findKey(log, DRIVER_STATION_KEYS);
  if (!dsKey) return -1;
  if (dsKey.endsWith("DriverStation/AllianceStation")) {
    // AdvantageKit, alliance station ID
    let tempDSData = log.getNumber(dsKey, time, time);
    if (tempDSData && tempDSData.values.length > 0) {
      let value = tempDSData.values[tempDSData.values.length - 1];
      switch (value) {
        case 1:
          return 3; // Red 1
        case 2:
          return 4; // Red 2
        case 3:
          return 5; // Red 3
        case 4:
          return 0; // Blue 1
        case 5:
          return 1; // Blue 2
        case 6:
          return 2; // Blue 3
      }
    }
  } else if (dsKey.endsWith("StationNumber")) {
    // WPILib, station number
    let tempDSData = log.getNumber(dsKey, time, time);
    if (tempDSData && tempDSData.values.length > 0) {
      let value = tempDSData.values[tempDSData.values.length - 1];
      if (getIsRedAlliance(log, time)) {
        switch (value) {
          case 1:
            return 3;
          case 2:
            return 4;
          case 3:
            return 5;
        }
      } else {
        switch (value) {
          case 1:
            return 0;
          case 2:
            return 1;
          case 3:
            return 2;
        }
      }
    }
  } else if (dsKey.endsWith("AllianceStation") || dsKey.endsWith("allianceStation")) {
    // Phoenix/FIRST DS, string value
    let tempDSData = log.getString(dsKey, time, time);
    if (tempDSData && tempDSData.values.length > 0) {
      let value = tempDSData.values[tempDSData.values.length - 1];
      switch (value) {
        case "Blue 1":
          return 0;
        case "Blue 2":
          return 1;
        case "Blue 3":
          return 2;
        case "Red 1":
          return 3;
        case "Red 2":
          return 4;
        case "Red 3":
          return 5;
      }
    }
  }
  return -1;
}

/** Extracts metadata information about the match (e.g. year, event, match number). */
export function getMatchInfo(log: Log): MatchInfo | null {
  // Get first enable time
  let enabledData = getEnabledData(log);
  let enabledTime: null | number = null;
  enabledData?.values.forEach((enabled, index) => {
    if (enabledTime === null && enabled) {
      enabledTime = enabledData!.timestamps[index];
    }
  });
  if (enabledTime === null) {
    return null;
  }

  // Get match info keys
  let systemTimeKey = findKey(log, SYSTEM_TIME_KEYS);
  let eventKey = findKey(log, EVENT_KEYS);
  let matchTypeKeys = findKey(log, MATCH_TYPE_KEYS);
  let matchNumberKeys = findKey(log, MATCH_NUMBER_KEYS);
  if (!eventKey || !matchTypeKeys || !matchNumberKeys) return null;

  // Read match info
  let info: MatchInfo = {
    year: 2022, // Default to 2022 for AdvantageKit logs that didn't include system time
    event: "",
    matchType: MatchType.Qualification,
    matchNumber: 1
  };
  if (systemTimeKey) {
    let epoch = getOrDefault(log, systemTimeKey, LoggableType.Number, enabledTime, info.year);
    let epochMillis = systemTimeKey.endsWith("Micros") ? epoch / 1.0e3 : epoch / 1.0e6;
    info.year = new Date(epochMillis).getUTCFullYear();
    // Reset to current year if the logged year is clearly wrong
    if (info.year < 2022) info.year = new Date().getUTCFullYear();
  }
  info.event = getOrDefault(log, eventKey, LoggableType.String, enabledTime, info.event);
  let matchType = getOrDefault(log, matchTypeKeys, LoggableType.Number, enabledTime, 0);
  if ([1, 2, 3].includes(matchType)) {
    info.matchType = matchType;
  } else {
    // Not a match
    return null;
  }
  info.matchNumber = getOrDefault(log, matchNumberKeys, LoggableType.Number, enabledTime, info.matchNumber);
  return info;
}

/** Checks whether a log field key belongs to a metadata table. */
export function isMetadataKey(key: string): boolean {
  let unmergedKey = removeMergePrefix(key);
  if (unmergedKey.startsWith("/NT:")) {
    unmergedKey = unmergedKey.slice(1);
  }
  return METADATA_KEYS.some((metadataKey) => unmergedKey === metadataKey || unmergedKey.startsWith(metadataKey + "/"));
}

/** Checks whether a full sidebar tree path (e.g. "/NT/Telemetry/Metadata") belongs to a metadata table. */
export function isMetadataTreePath(treePath: string): boolean {
  let unmergedPath = removeMergePrefix(treePath);
  return METADATA_TREE_PATHS.some(
    (metadataPath) => unmergedPath === metadataPath || unmergedPath.startsWith(metadataPath + "/")
  );
}

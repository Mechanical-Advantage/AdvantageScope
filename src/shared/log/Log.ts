// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { Decoder } from "@msgpack/msgpack";
import { Pose2d, Translation2d } from "../geometry";
import { Units } from "../units";
import { arraysEqual, checkArrayType } from "../util";
import { V3LogCommand, V3SchedulerProto } from "./LogCommandState";
import LogField from "./LogField";
import LogFieldTree from "./LogFieldTree";
import LoggableType from "./LoggableType";
import { PHOTON_PREFIX, STRUCT_PREFIX, applyKeyPrefix, getSchemaType, splitLogKey } from "./LogKeyUtils";
import { TYPE_KEY } from "./LogUtil";
import {
  LogValueSetAny,
  LogValueSetBoolean,
  LogValueSetBooleanArray,
  LogValueSetNumber,
  LogValueSetNumberArray,
  LogValueSetRaw,
  LogValueSetString,
  LogValueSetStringArray
} from "./LogValueSets";
import PhotonStructDecoder from "./PhotonStructDecoder";
import ProtoDecoder from "./ProtoDecoder";
import { getEnabledData } from "./RobotState";
import StructDecoder from "./StructDecoder";

/** Represents a collection of log fields. */
export default class Log {
  private DEFAULT_TIMESTAMP_RANGE: [number, number] = [0, 10];
  private msgpackDecoder = new Decoder();
  private structDecoder = new StructDecoder();
  private protoDecoder = new ProtoDecoder();
  private photonDecoder = new PhotonStructDecoder();

  private fields: { [id: string]: LogField } = {};
  private v3CommandSchedulers: {
    [id: string]: {
      commands: Map<number, V3LogCommand>;
      liveCommands: Set<number>;
    };
  } = {};
  private generatedParents: Set<string> = new Set(); // Children of these fields are generated
  private timestampRange: [number, number] | null = null;
  private timestampZero: number | null = null;
  private enableTimestampSetCache: boolean;
  private timestampSetCache: { [id: string]: { keys: string[]; timestamps: number[]; sourceCounts: number[] } } = {};
  private changedFields: Set<string> = new Set();
  private fieldUnitCache: { [id: string]: string | null } = {};

  private queuedStructs: QueuedStructure[] = [];
  private queuedStructArrays: QueuedStructure[] = [];
  private queuedProtos: QueuedStructure[] = [];

  constructor(enableTimestampSetCache = true) {
    this.enableTimestampSetCache = enableTimestampSetCache;
  }

  /** Checks if the field exists and registers it if necessary. */
  createBlankField(key: string, type: LoggableType) {
    if (key in this.fields) return;
    this.fields[key] = new LogField(type);
    this.changedFields.add(key);
    this.checkDSConsoleField(key);
  }

  /** Special case for DS console info so that the top-level console table can be dragged to the console tab. */
  private checkDSConsoleField(key: string) {
    if (
      key === "DS:/Dscomm/Console/ConsoleLine" ||
      key === "DS:/Dscomm/Console/ErrorInfo" ||
      key === "DS:/Dscomm/Console/ProgramCrashInfo" ||
      key.endsWith("/DS:/Dscomm/Console/ConsoleLine") ||
      key.endsWith("/DS:/Dscomm/Console/ErrorInfo") ||
      key.endsWith("/DS:/Dscomm/Console/ProgramCrashInfo")
    ) {
      let suffixLength = 0;
      if (key.endsWith("ConsoleLine")) {
        suffixLength = "ConsoleLine".length;
      } else if (key.endsWith("ErrorInfo")) {
        suffixLength = "ErrorInfo".length;
      } else if (key.endsWith("ProgramCrashInfo")) {
        suffixLength = "ProgramCrashInfo".length;
      }
      const consoleKey = key.slice(0, -(suffixLength + 1));
      if (!(consoleKey in this.fields)) {
        this.createBlankField(consoleKey, LoggableType.Empty);
        this.setStructuredType(consoleKey, "Console");
      }
    }
  }

  /** Removes all data for a field. */
  deleteField(key: string) {
    if (key in this.fields) {
      delete this.fields[key];
      delete this.fieldUnitCache[key];
      this.generatedParents.delete(key);
      this.changedFields.delete(key);

      // Update timestamp cache
      Object.entries(this.timestampSetCache).forEach(([uuid, cacheValues]) => {
        if (cacheValues.keys.includes(key)) {
          cacheValues.keys = cacheValues.keys.filter((x) => x !== key);
          let newTimestamps = [...new Set(cacheValues.keys.map((key) => this.fields[key].getTimestamps()).flat())];
          newTimestamps.sort((a, b) => a - b);
          this.timestampSetCache[uuid].timestamps = newTimestamps;
          this.timestampSetCache[uuid].sourceCounts = cacheValues.keys.map(
            (key) => this.fields[key].getTimestamps().length
          );
        }
      });
    }
  }

  /** Clears all data before the provided timestamp. */
  clearBeforeTime(timestamp: number, updateZero = true) {
    if (this.timestampRange === null) {
      this.timestampRange = [timestamp, timestamp];
    } else if (this.timestampRange[0] < timestamp) {
      this.timestampRange[0] = timestamp;
      if (this.timestampRange[1] < this.timestampRange[0]) {
        this.timestampRange[1] = this.timestampRange[0];
      }
    }
    if (updateZero && (this.timestampZero === null || this.timestampZero < timestamp)) {
      this.timestampZero = timestamp;
    }
    Object.values(this.timestampSetCache).forEach((cache) => {
      while (cache.timestamps.length >= 2 && cache.timestamps[1] <= timestamp) {
        cache.timestamps.shift();
      }
      if (cache.timestamps.length > 0 && cache.timestamps[0] < timestamp) {
        cache.timestamps[0] = timestamp;
      }
    });
    Object.values(this.fields).forEach((field) => {
      field.clearBeforeTime(timestamp);
    });
    Object.values(this.v3CommandSchedulers).forEach((scheduler) => {
      let idsToDelete: number[] = [];
      scheduler.commands.forEach((cmd, id) => {
        if (cmd.range[1] < timestamp) {
          idsToDelete.push(id);
        } else if (cmd.range[0] < timestamp) {
          cmd.range[0] = timestamp;
        }
      });
      idsToDelete.forEach((id) => {
        let cmd = scheduler.commands.get(id);
        if (cmd && cmd.parentId !== undefined) {
          let parent = scheduler.commands.get(cmd.parentId);
          if (parent) {
            parent.children = parent.children.filter((child) => child.id !== id);
          }
        }
        scheduler.commands.delete(id);
        scheduler.liveCommands.delete(id);
      });
    });
  }

  /** Adjusts the timestamp range based on a known timestamp. */
  updateRangeWithTimestamp(timestamp: number) {
    if (this.timestampRange === null) {
      this.timestampRange = [timestamp, timestamp];
    } else if (timestamp < this.timestampRange[0]) {
      this.timestampRange[0] = timestamp;
    } else if (timestamp > this.timestampRange[1]) {
      this.timestampRange[1] = timestamp;
    }
    if (this.timestampZero === null || timestamp < this.timestampZero) {
      this.timestampZero = timestamp;
    }
  }

  /** Updates the timestamp range and set caches if necessary. */
  private processTimestamp(key: string, timestamp: number) {
    // Update timestamp range
    this.updateRangeWithTimestamp(timestamp);

    // Update timestamp set caches
    if (this.enableTimestampSetCache) {
      Object.values(this.timestampSetCache).forEach((cache) => {
        if (cache.keys.includes(key) && !cache.timestamps.includes(timestamp)) {
          let insertIndex = cache.timestamps.findIndex((x) => x > timestamp);
          if (insertIndex === -1) {
            insertIndex = cache.timestamps.length;
          }
          cache.timestamps.splice(insertIndex, 0, timestamp);
        }
      });
    }
  }

  /** Returns the set of fields that have changed since the last call. */
  getChangedFields(): Set<string> {
    let output = this.changedFields;
    this.changedFields = new Set();
    return output;
  }

  /** Returns an array of registered field keys. */
  getFieldKeys(): string[] {
    return Object.keys(this.fields);
  }

  /** Returns the count of fields (excluding array item fields). */
  getFieldCount(): number {
    return Object.keys(this.fields).filter((field) => !this.isGenerated(field)).length;
  }

  /** Returns the internal field object for a key. Prefer other methods when possible. */
  getField(key: string): LogField | null {
    if (key in this.fields) {
      return this.fields[key];
    } else {
      return null;
    }
  }

  /**
   * Gets all commands for a scheduler key.
   *
   * @param schedulerKey The key of the logged scheduler data
   * @param start The start time of the range to search for commands
   * @param end The end time of the range to search for commands
   */
  getV3Commands(schedulerKey: string, start: number, end: number): V3LogCommand[] {
    if (!(schedulerKey in this.v3CommandSchedulers)) {
      return [];
    }

    const scheduler = this.v3CommandSchedulers[schedulerKey];

    // Look for commands for the specified mechanism
    return scheduler.commands
      .values()
      .filter((command) => command.range[1] >= start && command.range[0] <= end)
      .toArray();
  }

  /** Returns the list of commands for a command scheduler key. */
  getV3CommandScheduler(key: string): V3LogCommand[] | undefined {
    if (key in this.v3CommandSchedulers) {
      return Array.from(this.v3CommandSchedulers[key].commands.values()).map((cmd) => ({
        id: cmd.id,
        parentId: cmd.parentId,
        name: cmd.name,
        requirements: [...cmd.requirements],
        range: [cmd.range[0], cmd.range[1]],
        children: [],
        depth: cmd.depth,
        isDefaultCommand: cmd.isDefaultCommand
      }));
    } else {
      return undefined;
    }
  }

  /** Sets the command scheduler data for a key. */
  setV3CommandScheduler(key: string, commandList: V3LogCommand[]) {
    let commands = new Map<number, V3LogCommand>();
    commandList.forEach((cmd) => {
      commands.set(cmd.id, {
        id: cmd.id,
        parentId: cmd.parentId,
        name: cmd.name,
        requirements: [...cmd.requirements],
        range: [cmd.range[0], cmd.range[1]],
        children: [],
        depth: cmd.depth,
        isDefaultCommand: cmd.isDefaultCommand
      });
    });
    commands.forEach((cmd) => {
      if (cmd.parentId !== undefined) {
        let parent = commands.get(cmd.parentId);
        if (parent) {
          parent.children.push(cmd);
        }
      }
    });
    this.v3CommandSchedulers[key] = {
      commands: commands,
      liveCommands: new Set()
    };
  }

  /** Adds an existing log field to this log. */
  setField(key: string, field: LogField) {
    this.fields[key] = field;
    this.changedFields.add(key);
    this.checkDSConsoleField(key);
  }

  /** Returns the constant field type. */
  getType(key: string): LoggableType | null {
    if (key in this.fields) {
      return this.fields[key].getType();
    } else {
      return null;
    }
  }

  /** Returns a boolean that toggles when a value is removed from the field. */
  getStripingReference(key: string): boolean {
    if (key in this.fields) {
      return this.fields[key].getStripingReference();
    } else {
      return false;
    }
  }

  /** Returns the structured type string for a field. */
  getStructuredType(key: string): string | null {
    if (key in this.fields) {
      return this.fields[key].structuredType;
    } else {
      return null;
    }
  }

  /** Sets the structured type string for a field. */
  setStructuredType(key: string, type: string | null) {
    if (key in this.fields) {
      this.fields[key].structuredType = type;
      this.changedFields.add(key);
    }
  }

  /** Returns the WPILib type string for a field. */
  getWpilibType(key: string): string | null {
    if (key in this.fields) {
      return this.fields[key].wpilibType;
    } else {
      return null;
    }
  }

  /** Sets the WPILib type string for a field. */
  setWpilibType(key: string, type: string) {
    if (key in this.fields) {
      this.fields[key].wpilibType = type;
      this.changedFields.add(key);
    }
  }

  /** Returns the metadata string for a field. */
  getMetadataString(key: string): string {
    if (key in this.fields) {
      return this.fields[key].metadataString;
    } else {
      return "";
    }
  }

  /** Sets the WPILib metadata string for a field. */
  setMetadataString(key: string, type: string) {
    if (key in this.fields) {
      this.fields[key].metadataString = type;
      this.changedFields.add(key);
      delete this.fieldUnitCache[key];
    }
  }

  /** Returns the unit detected for a numeric field based on the metadata and field key. */
  getUnit(key: string): string | null {
    let getUnitImpl = (): string | null => {
      // Parse from structured type
      let structType: string | null = null;
      let structChildKey = "";
      let parentLength = 0;
      this.getFieldKeys().forEach((parentKey) => {
        if (
          parentKey.length > parentLength &&
          key.startsWith(parentKey) &&
          this.getStructuredType(parentKey) !== null
        ) {
          structType = this.getStructuredType(parentKey);
          structChildKey = key.slice(parentKey.length + 1); // Remove leading slash
          parentLength = parentKey.length;
        }
      });
      if (structType !== null) {
        let structUnitInfo = Units.STRUCT_UNITS[structType];
        if (structUnitInfo !== undefined && structChildKey in structUnitInfo) {
          return structUnitInfo[structChildKey];
        }
      }

      // Parse from metadata JSON
      try {
        let metadataParsed = JSON.parse(this.fields[key].metadataString);
        if (typeof metadataParsed === "object") {
          let unitValue = "";
          ["unit", "units", "Unit", "Units"].forEach((key) => {
            if (key in metadataParsed) unitValue = metadataParsed[key].toLowerCase();
          });
          if (unitValue !== "" && unitValue in Units.UNIT_SUFFIXES) return Units.UNIT_SUFFIXES[unitValue];
        }
      } catch {}

      // Parse from metadata string (nonstandard, Hoot only)
      let unitLines = this.fields[key].metadataString
        .split("\n")
        .filter((line) => line.toLowerCase().startsWith("unit"));
      for (let i = 0; i < unitLines.length; i++) {
        let unit = Units.getUnitForField(unitLines[i]);
        if (unit !== null) return unit;
      }

      // Parse from field key
      let unit = Units.getUnitForField(key);
      if (unit !== null) return unit;

      // Parse from numeric array parent
      if (key.endsWith("/length")) return null;
      let parentKey = this.getGeneratedParent(key);
      if (parentKey === null) return null;
      let parentType = this.getType(parentKey);
      if (parentType !== LoggableType.NumberArray) return null;
      return Units.getUnitForField(parentKey);
    };

    // Apply cache
    if (!(key in this.fields)) return null;
    if (this.fields[key].getType() !== LoggableType.Number) return null;
    if (!(key in this.fieldUnitCache)) this.fieldUnitCache[key] = getUnitImpl() ?? null;
    return this.fieldUnitCache[key];
  }

  /** Returns whether there was an attempt to write a conflicting type to a field. */
  getTypeWarning(key: string): boolean {
    if (key in this.fields) {
      return this.fields[key].typeWarning;
    } else {
      return false;
    }
  }

  /** Returns whether the key is generated. */
  isGenerated(key: string): boolean {
    return this.getGeneratedParent(key) !== null;
  }

  /** If the key is generated, returns its parent. */
  getGeneratedParent(key: string): string | null {
    let parentKeys = Array.from(this.generatedParents);
    for (let i = 0; i < parentKeys.length; i++) {
      let parentKey = parentKeys[i];
      if (key.length > parentKey.length + 1 && key.startsWith(parentKey + "/")) return parentKey;
    }
    return null;
  }

  /** Returns whether this key causes its children to be marked generated. */
  isGeneratedParent(key: string) {
    return this.generatedParents.has(key);
  }

  /** Sets the key to cause its children to be marked generated. */
  setGeneratedParent(key: string) {
    this.generatedParents.add(key);
  }

  /** Returns the combined timestamps from a set of fields.
   *
   * If a UUID is provided, the last set of keys will be cached so
   * that data can be retrieved more quickly for subsequent calls. */
  getTimestamps(keys: string[], uuid: string | null = null): number[] {
    let output: number[] = [];
    keys = keys.filter((key) => key in this.fields);
    if (keys.length > 1) {
      // Multiple fields, read from cache if possible
      let saveCache = false;
      if (uuid !== null && this.enableTimestampSetCache) {
        if (
          uuid in this.timestampSetCache &&
          arraysEqual(this.timestampSetCache[uuid].keys, keys) &&
          arraysEqual(
            this.timestampSetCache[uuid].sourceCounts,
            keys.map((key) => this.fields[key].getTimestamps().length)
          )
        ) {
          return [...this.timestampSetCache[uuid].timestamps];
        }
        this.timestampSetCache[uuid] = {
          keys: keys,
          timestamps: [],
          sourceCounts: keys.map(() => 0)
        };
        saveCache = true;
      }

      // Get new data
      output = [...new Set(keys.map((key) => this.fields[key].getTimestamps()).flat())];
      output.sort((a, b) => a - b);
      if (saveCache && uuid) {
        this.timestampSetCache[uuid].timestamps = output;
        this.timestampSetCache[uuid].sourceCounts = keys.map((key) => this.fields[key].getTimestamps().length);
      }
    } else if (keys.length === 1) {
      // Single field
      output = [...this.fields[keys[0]].getTimestamps()];
    }
    return output;
  }

  /** Returns the range of timestamps across all fields. */
  getTimestampRange(): [number, number] {
    if (this.timestampRange === null) {
      return [...this.DEFAULT_TIMESTAMP_RANGE];
    } else {
      return [...this.timestampRange];
    }
  }

  /** Returns the value to add to timestamps before displaying them. */
  getTimestampDisplayOffset(): number {
    if (window.preferences) {
      switch (window.preferences.timestamps) {
        case "start-zero":
          return -(this.timestampZero ?? 0);
        case "original":
          return 0;
      }
    }
    return 0;
  }

  /** Returns the most recent timestamp across all fields. */
  getLastTimestamp(): number {
    let timestamps = this.getTimestamps(this.getFieldKeys());
    return timestamps[timestamps.length - 1];
  }

  /** Organizes the fields into a tree structure. */
  getFieldTree(includeGenerated: boolean = true, prefix: string = ""): { [id: string]: LogFieldTree } {
    let root: { [id: string]: LogFieldTree } = {};
    Object.keys(this.fields).forEach((key) => {
      if (!key.startsWith(prefix)) return;
      if (!includeGenerated && this.isGenerated(key)) return;
      let position: LogFieldTree = { fullKey: null, children: root };
      key = key.slice(prefix.length);
      splitLogKey(key.slice(key.startsWith("/") ? 1 : 0)).forEach((table) => {
        if (table === "") return;
        if (!(table in position.children)) {
          position.children[table] = { fullKey: null, children: {} };
        }
        position = position.children[table];
      });
      if (position.fullKey === null || !key.endsWith("/")) {
        position.fullKey = key;
      }
    });
    return root;
  }

  /** Try to write all of the queued structures. */
  private attemptQueuedStructures() {
    let queuedStructs = [...this.queuedStructs];
    let queuedStructArrays = [...this.queuedStructArrays];
    let queuedProtos = [...this.queuedProtos];
    this.queuedStructs = [];
    this.queuedStructArrays = [];
    this.queuedProtos = [];
    queuedStructs.forEach((item) => {
      this.putStruct(item.key, item.timestamp, item.value, item.schemaType, false);
    });
    queuedStructArrays.forEach((item) => {
      this.putStruct(item.key, item.timestamp, item.value, item.schemaType, true);
    });
    queuedProtos.forEach((item) => {
      this.putProto(item.key, item.timestamp, item.value, item.schemaType);
    });
  }

  /** Reads a set of generic values from the field. */
  getRange(key: string, start: number, end: number, uuid?: string, startOffset?: number): LogValueSetAny | undefined {
    if (key in this.fields) return this.fields[key].getRange(start, end, uuid);
  }

  /** Reads a set of Raw values from the field. */
  getRaw(key: string, start: number, end: number, uuid?: string, startOffset?: number): LogValueSetRaw | undefined {
    if (key in this.fields) return this.fields[key].getRaw(start, end, uuid);
  }

  /** Reads a set of Boolean values from the field. */
  getBoolean(
    key: string,
    start: number,
    end: number,
    uuid?: string,
    startOffset?: number
  ): LogValueSetBoolean | undefined {
    if (key in this.fields) return this.fields[key].getBoolean(start, end, uuid, startOffset);
  }

  /** Reads a set of Number values from the field. */
  getNumber(
    key: string,
    start: number,
    end: number,
    uuid?: string,
    startOffset?: number
  ): LogValueSetNumber | undefined {
    if (key in this.fields) return this.fields[key].getNumber(start, end, uuid, startOffset);
  }

  /** Reads a set of String values from the field. */
  getString(
    key: string,
    start: number,
    end: number,
    uuid?: string,
    startOffset?: number
  ): LogValueSetString | undefined {
    if (key in this.fields) return this.fields[key].getString(start, end, uuid, startOffset);
  }

  /** Reads a set of BooleanArray values from the field. */
  getBooleanArray(
    key: string,
    start: number,
    end: number,
    uuid?: string,
    startOffset?: number
  ): LogValueSetBooleanArray | undefined {
    if (key in this.fields) return this.fields[key].getBooleanArray(start, end, uuid, startOffset);
  }

  /** Reads a set of NumberArray values from the field. */
  getNumberArray(
    key: string,
    start: number,
    end: number,
    uuid?: string,
    startOffset?: number
  ): LogValueSetNumberArray | undefined {
    if (key in this.fields) return this.fields[key].getNumberArray(start, end, uuid, startOffset);
  }

  /** Reads a set of StringArray values from the field. */
  getStringArray(
    key: string,
    start: number,
    end: number,
    uuid?: string,
    startOffset?: number
  ): LogValueSetStringArray | undefined {
    if (key in this.fields) return this.fields[key].getStringArray(start, end, uuid, startOffset);
  }

  /** Writes a new Raw value to the field. */
  putRaw(key: string, timestamp: number, value: Uint8Array) {
    this.createBlankField(key, LoggableType.Raw);
    this.fields[key].putRaw(timestamp, value);
    this.changedFields.add(key);
    if (this.fields[key].getType() === LoggableType.Raw) {
      this.processTimestamp(key, timestamp); // Only update timestamp if type is correct
    }

    // Check for struct schema
    let schemaType = getSchemaType(key);
    if (schemaType !== null) {
      if (schemaType.startsWith(STRUCT_PREFIX)) {
        this.structDecoder.addSchema(schemaType.slice(STRUCT_PREFIX.length), value);
        this.photonDecoder.addSchema(schemaType.slice(STRUCT_PREFIX.length), value);
        this.attemptQueuedStructures();
      }
      if (schemaType.startsWith(PHOTON_PREFIX)) {
        this.photonDecoder.addSchema(schemaType.slice(PHOTON_PREFIX.length), value);
        this.attemptQueuedStructures();
      }
    }
  }

  /** Writes a new Boolean value to the field. */
  putBoolean(key: string, timestamp: number, value: boolean) {
    this.createBlankField(key, LoggableType.Boolean);
    this.fields[key].putBoolean(timestamp, value);
    this.changedFields.add(key);
    if (this.fields[key].getType() === LoggableType.Boolean) {
      this.processTimestamp(key, timestamp); // Only update timestamp if type is correct
    }
  }

  /** Writes a new Number value to the field. */
  putNumber(key: string, timestamp: number, value: number) {
    this.createBlankField(key, LoggableType.Number);
    this.fields[key].putNumber(timestamp, value);
    this.changedFields.add(key);
    if (this.fields[key].getType() === LoggableType.Number) {
      this.processTimestamp(key, timestamp); // Only update timestamp if type is correct
    }
  }

  /** Writes a new String value to the field. */
  putString(key: string, timestamp: number, value: string) {
    this.createBlankField(key, LoggableType.String);
    this.fields[key].putString(timestamp, value);
    this.changedFields.add(key);
    if (this.fields[key].getType() === LoggableType.String) {
      this.processTimestamp(key, timestamp); // Only update timestamp if type is correct
    }

    // Check for type key
    if (key.endsWith("/" + TYPE_KEY)) {
      let parentKey = key.slice(0, -("/" + TYPE_KEY).length);
      this.createBlankField(parentKey, LoggableType.Empty);
      this.changedFields.add(parentKey);
      this.processTimestamp(parentKey, timestamp);
      this.setStructuredType(parentKey, value);
    }
  }

  /** Writes a new BooleanArray value to the field. */
  putBooleanArray(key: string, timestamp: number, value: boolean[]) {
    this.createBlankField(key, LoggableType.BooleanArray);
    this.fields[key].putBooleanArray(timestamp, value);
    this.changedFields.add(key);
    if (this.fields[key].getType() === LoggableType.BooleanArray) {
      this.processTimestamp(key, timestamp);
      this.setGeneratedParent(key);
      {
        let lengthKey = key + "/length";
        this.createBlankField(lengthKey, LoggableType.Number);
        this.processTimestamp(lengthKey, timestamp);
        this.fields[lengthKey].putNumber(timestamp, value.length);
        this.changedFields.add(lengthKey);
      }
      for (let i = 0; i < value.length; i++) {
        if (this.enableTimestampSetCache) {
          // Only useful for timestamp set cache
          this.processTimestamp(key + "/" + i.toString(), timestamp);
        }
        let itemKey = key + "/" + i.toString();
        this.createBlankField(itemKey, LoggableType.Boolean);
        this.fields[itemKey].putBoolean(timestamp, value[i]);
        this.changedFields.add(itemKey);
      }
    }
  }

  /** Writes a new NumberArray value to the field. */
  putNumberArray(key: string, timestamp: number, value: number[]) {
    this.createBlankField(key, LoggableType.NumberArray);
    this.fields[key].putNumberArray(timestamp, value);
    this.changedFields.add(key);
    if (this.fields[key].getType() === LoggableType.NumberArray) {
      this.processTimestamp(key, timestamp);
      this.setGeneratedParent(key);
      {
        let lengthKey = key + "/length";
        this.createBlankField(lengthKey, LoggableType.Number);
        this.processTimestamp(lengthKey, timestamp);
        this.fields[lengthKey].putNumber(timestamp, value.length);
        this.changedFields.add(lengthKey);
      }
      for (let i = 0; i < value.length; i++) {
        if (this.enableTimestampSetCache) {
          // Only useful for timestamp set cache
          this.processTimestamp(key + "/" + i.toString(), timestamp);
        }
        let itemKey = key + "/" + i.toString();
        this.createBlankField(itemKey, LoggableType.Number);
        this.fields[itemKey].putNumber(timestamp, value[i]);
        this.changedFields.add(itemKey);
      }
    }
  }

  /** Writes a new StringArray value to the field. */
  putStringArray(key: string, timestamp: number, value: string[]) {
    this.createBlankField(key, LoggableType.StringArray);
    this.fields[key].putStringArray(timestamp, value);
    this.changedFields.add(key);
    if (this.fields[key].getType() === LoggableType.StringArray) {
      this.processTimestamp(key, timestamp);
      this.setGeneratedParent(key);
      {
        let lengthKey = key + "/length";
        this.createBlankField(lengthKey, LoggableType.Number);
        this.processTimestamp(lengthKey, timestamp);
        this.fields[lengthKey].putNumber(timestamp, value.length);
        this.changedFields.add(lengthKey);
      }
      for (let i = 0; i < value.length; i++) {
        if (this.enableTimestampSetCache) {
          // Only useful for timestamp set cache
          this.processTimestamp(key + "/" + i.toString(), timestamp);
        }
        let itemKey = key + "/" + i.toString();
        this.createBlankField(itemKey, LoggableType.String);
        this.fields[itemKey].putString(timestamp, value[i]);
        this.changedFields.add(itemKey);
      }
    }
  }

  /** Writes an unknown array or object to the children of the field. */
  putUnknownStruct(key: string, timestamp: number, value: unknown, allowRootWrite = false) {
    if (value === null) return;

    // Check for primitive types first (if first call, writing to the root is not allowed)
    switch (typeof value) {
      case "boolean":
        if (!allowRootWrite) return;
        this.putBoolean(key, timestamp, value);
        return;
      case "number":
        if (!allowRootWrite) return;
        this.putNumber(key, timestamp, value);
        return;
      case "string":
        if (!allowRootWrite) return;
        this.putString(key, timestamp, value);
        return;
    }
    if (value instanceof Uint8Array) {
      if (!allowRootWrite) return;
      this.putRaw(key, timestamp, value);
      return;
    }

    // Not a primitive, call recursively
    if (value instanceof Map) {
      // Add object entries
      for (const [objectKey, objectValue] of value.entries()) {
        this.putUnknownStruct(key + "/" + objectKey, timestamp, objectValue, true);
      }
    } else if (Array.isArray(value)) {
      // If all items are the same type, add whole array
      let existingType = this.getType(key);
      if (
        allowRootWrite &&
        (value.length > 0 ? checkArrayType(value, "boolean") : existingType === LoggableType.BooleanArray)
      ) {
        this.putBooleanArray(key, timestamp, value);
      } else if (
        allowRootWrite &&
        (value.length > 0 ? checkArrayType(value, "number") : existingType === LoggableType.NumberArray)
      ) {
        this.putNumberArray(key, timestamp, value);
      } else if (
        allowRootWrite &&
        (value.length > 0 ? checkArrayType(value, "string") : existingType === LoggableType.StringArray)
      ) {
        this.putStringArray(key, timestamp, value);
      } else {
        // Add array items as unknown structs
        {
          let lengthKey = key + "/length";
          this.createBlankField(lengthKey, LoggableType.Number);
          this.processTimestamp(lengthKey, timestamp);
          this.fields[lengthKey].putNumber(timestamp, value.length);
        }
        for (let i = 0; i < value.length; i++) {
          this.putUnknownStruct(key + "/" + i.toString(), timestamp, value[i], true);
        }
      }
    } else if (typeof value === "object") {
      // Add object entries
      for (const [objectKey, objectValue] of Object.entries(value)) {
        this.putUnknownStruct(key + "/" + objectKey, timestamp, objectValue, true);
      }
    }
  }

  /** Writes a JSON-encoded string value to the field. */
  putJSON(key: string, timestamp: number, value: string) {
    this.putString(key, timestamp, value);
    if (this.fields[key].getType() === LoggableType.String) {
      this.setGeneratedParent(key);
      this.setStructuredType(key, "JSON");
      let decodedValue: unknown = null;
      try {
        decodedValue = JSON.parse(value) as unknown;
      } catch {}
      if (decodedValue !== null) {
        this.putUnknownStruct(key, timestamp, decodedValue);
      }
    }
  }

  /** Writes a msgpack-encoded raw value to the field. */
  putMsgpack(key: string, timestamp: number, value: Uint8Array) {
    this.putRaw(key, timestamp, value);
    if (this.fields[key].getType() === LoggableType.Raw) {
      this.setGeneratedParent(key);
      this.setStructuredType(key, "MessagePack");
      let decodedValue: unknown = null;
      try {
        decodedValue = this.msgpackDecoder.decode(value);
      } catch {}
      if (decodedValue !== null) {
        this.putUnknownStruct(key, timestamp, decodedValue);
      }
    }
  }

  /** Writes a photonstruct-encoded raw value to the field.
   *
   * The schema type should not include "photonstruct:"
   */
  putPhotonStruct(key: string, timestamp: number, value: Uint8Array, schemaType: string) {
    this.putRaw(key, timestamp, value);
    if (this.fields[key].getType() === LoggableType.Raw) {
      this.setGeneratedParent(key);
      this.setStructuredType(key, schemaType);
      let decodedData: { data: unknown; schemaTypes: { [key: string]: string } } | null = null;
      try {
        decodedData = this.photonDecoder.decode(schemaType, value);
      } catch {}
      if (decodedData !== null) {
        this.putUnknownStruct(key, timestamp, decodedData.data);
        Object.entries(decodedData.schemaTypes).forEach(([childKey, schemaType]) => {
          // Create the key so it can be dragged even though it doesn't have data
          let fullChildKey = key + "/" + childKey;
          this.createBlankField(fullChildKey, LoggableType.Empty);
          this.processTimestamp(fullChildKey, timestamp);
          this.setStructuredType(fullChildKey, schemaType);
        });
      } else {
        this.queuedStructs.push({
          key: key,
          timestamp: timestamp,
          value: value,
          schemaType: schemaType
        });
      }
    }
  }

  /** Writes a struct-encoded raw value to the field.
   *
   * The schema type should not include "struct:" or "[]"
   */
  putStruct(key: string, timestamp: number, value: Uint8Array, schemaType: string, isArray: boolean) {
    this.putRaw(key, timestamp, value);
    if (this.fields[key].getType() === LoggableType.Raw) {
      this.setGeneratedParent(key);
      this.setStructuredType(key, schemaType + (isArray ? "[]" : ""));

      if (
        (schemaType === "Translation3d" || schemaType === "Pose3d" || schemaType === "Transform3d") &&
        value.length > 5000
      ) {
        // Special case: skip full decoding for large arrays of game piece poses (#477 workaround)
        return;
      }

      // Decode data
      let decodedData: { data: unknown; schemaTypes: { [key: string]: string } } | null = null;
      try {
        decodedData = isArray
          ? this.structDecoder.decodeArray(schemaType, value)
          : this.structDecoder.decode(schemaType, value);
      } catch {}
      if (decodedData !== null) {
        this.putUnknownStruct(key, timestamp, decodedData.data);
        Object.entries(decodedData.schemaTypes).forEach(([childKey, schemaType]) => {
          // Create the key so it can be dragged even though it doesn't have data
          let fullChildKey = key + "/" + childKey;
          this.createBlankField(fullChildKey, LoggableType.Empty);
          this.processTimestamp(fullChildKey, timestamp);
          this.setStructuredType(fullChildKey, schemaType);
        });
      } else {
        (isArray ? this.queuedStructArrays : this.queuedStructs).push({
          key: key,
          timestamp: timestamp,
          value: value,
          schemaType: schemaType
        });
      }
    }
  }

  /** Writes a protobuf-encoded raw value to the field.
   *
   * The schema type should not include "proto:" but should include
   * the full package (e.g. "wpi.proto.ProtobufPose2d")
   */
  putProto(key: string, timestamp: number, value: Uint8Array, schemaType: string) {
    // Check for schema
    if (schemaType === "FileDescriptorProto") {
      this.protoDecoder.addDescriptor(value);
      this.putRaw(key, timestamp, value);
      this.attemptQueuedStructures();
      return;
    }

    // Special case for command schedulers. The protobuf data is flat for storage, but we can reorganize into
    // pointers and a graph structure for easier navigation on the renderer side.
    if (schemaType === "wpi.proto.ProtobufScheduler") {
      if (this.fields[key].getType() === LoggableType.Raw) {
        this.setGeneratedParent(key);
        this.setStructuredType(key, ProtoDecoder.getFriendlySchemaType(schemaType));
        let decodedData: { data: unknown; schemaTypes: { [key: string]: string } } | null = null;
        try {
          decodedData = this.protoDecoder.decode(schemaType, value);
        } catch {}

        if (decodedData !== null) {
          let scheduler = decodedData.data as V3SchedulerProto;
          this.v3CommandSchedulers[key] ||= {
            commands: new Map(),
            liveCommands: new Set()
          };

          let localCommands = this.v3CommandSchedulers[key].commands;
          let localLiveCommands = this.v3CommandSchedulers[key].liveCommands;

          localLiveCommands.forEach((id) => {
            let range = localCommands.get(id)?.range;
            if (range) {
              range[1] = timestamp;
            }
          });
          localLiveCommands.clear();

          // Parse command data
          scheduler.running_commands.forEach((cmd) => {
            const existingCommand = localCommands.get(cmd.id);
            localLiveCommands.add(cmd.id);
            if (existingCommand) {
              // This command has been seen before, bump the end of its range but otherwise do not modify
              existingCommand.range[1] = timestamp;
            } else {
              // First time, add a record for it
              const newCommand: V3LogCommand = {
                id: cmd.id,
                parentId: cmd.parent_id,
                name: cmd.name,
                requirements: cmd.requirements.map((req) => req.name),
                range: [timestamp, timestamp],
                children: [],
                depth: 0,
                isDefaultCommand: cmd.is_default_command
              };

              // Add to the map
              localCommands.set(cmd.id, newCommand);

              // Add to the parent's children list
              if (cmd.parent_id) {
                const parentCommand = localCommands.get(cmd.parent_id);
                if (parentCommand) {
                  parentCommand.children.push(newCommand);
                  newCommand.depth = parentCommand.depth + 1;
                }
              }
            }
          });
        } else {
          this.queuedProtos.push({
            key: key,
            timestamp: timestamp,
            value: value,
            schemaType: schemaType
          });
        }
      }
    }

    // Not a schema, continue normally
    this.putRaw(key, timestamp, value);
    if (this.fields[key].getType() === LoggableType.Raw) {
      this.setGeneratedParent(key);
      this.setStructuredType(key, ProtoDecoder.getFriendlySchemaType(schemaType));
      let decodedData: { data: unknown; schemaTypes: { [key: string]: string } } | null = null;
      try {
        decodedData = this.protoDecoder.decode(schemaType, value);
      } catch {}
      if (decodedData !== null) {
        this.putUnknownStruct(key, timestamp, decodedData.data);
        Object.entries(decodedData.schemaTypes).forEach(([childKey, schemaType]) => {
          // Create the key so it can be dragged even though it doesn't have data
          let fullChildKey = key + "/" + childKey;
          this.createBlankField(fullChildKey, LoggableType.Empty);
          this.processTimestamp(fullChildKey, timestamp);
          this.setStructuredType(fullChildKey, schemaType);
        });
      } else {
        this.queuedProtos.push({
          key: key,
          timestamp: timestamp,
          value: value,
          schemaType: schemaType
        });
      }
    }
  }

  /** Writes a pose with the "Pose2d" structured type. */
  putPose(key: string, timestamp: number, pose: Pose2d) {
    const translationKey = key + "/translation";
    const rotationKey = key + "/rotation";
    this.putNumber(translationKey + "/x", timestamp, pose.translation[0]);
    this.putNumber(translationKey + "/y", timestamp, pose.translation[1]);
    this.putNumber(rotationKey + "/value", timestamp, pose.rotation);
    if (!(key in this.fields)) {
      this.createBlankField(key, LoggableType.Empty);
      this.setStructuredType(key, "Pose2d");
      this.setGeneratedParent(key);
      this.processTimestamp(key, timestamp);
    }
    if (!(translationKey in this.fields)) {
      this.createBlankField(translationKey, LoggableType.Empty);
      this.setStructuredType(translationKey, "Translation2d");
      this.processTimestamp(translationKey, timestamp);
    }
    if (!(rotationKey in this.fields)) {
      this.createBlankField(rotationKey, LoggableType.Empty);
      this.setStructuredType(rotationKey, "Rotation2d");
      this.processTimestamp(rotationKey, timestamp);
    }
  }

  /** Writes a translation array with the "Translation2d[]" structured type. */
  putTranslationArray(key: string, timestamp: number, translations: Translation2d[]) {
    if (!(key in this.fields)) {
      this.createBlankField(key, LoggableType.Empty);
      this.setStructuredType(key, "Translation2d[]");
      this.setGeneratedParent(key);
      this.processTimestamp(key, timestamp);
    }
    this.putNumber(key + "/length", timestamp, translations.length);
    for (let i = 0; i < translations.length; i++) {
      const itemKey = key + "/" + i.toString();
      if (!(itemKey in this.fields)) {
        this.createBlankField(itemKey, LoggableType.Empty);
        this.setStructuredType(itemKey, "Translation2d");
        this.processTimestamp(itemKey, timestamp);
      }
      this.putNumber(itemKey + "/x", timestamp, translations[i][0]);
      this.putNumber(itemKey + "/y", timestamp, translations[i][1]);
    }
  }

  /** Merges a new log into this log. Returns the timestamp offset. */
  mergeWith(source: Log, prefix = ""): number {
    // Serialize source and adjust timestamps
    let offset = 0;
    let targetEnabledData = getEnabledData(this);
    let sourceEnabledData = getEnabledData(source);
    if (
      targetEnabledData &&
      sourceEnabledData &&
      targetEnabledData.values.includes(true) &&
      sourceEnabledData.values.includes(true)
    ) {
      offset =
        targetEnabledData.timestamps[targetEnabledData.values.indexOf(true)] -
        sourceEnabledData.timestamps[sourceEnabledData.values.indexOf(true)];
    }
    let sourceSerialized = source.toSerialized();
    Object.values(sourceSerialized.fields).forEach((field) => {
      let typedField = field as { timestamps: number[]; values: number[] };
      typedField.timestamps = typedField.timestamps.map((timestamp) => timestamp + offset);
    });
    if (sourceSerialized.timestampRange !== null) {
      sourceSerialized.timestampRange = (sourceSerialized.timestampRange as number[]).map(
        (timestamp) => timestamp + offset
      );
    }
    if (sourceSerialized.timestampZero !== null && sourceSerialized.timestampZero !== undefined) {
      sourceSerialized.timestampZero += offset;
    }

    // Merge fields
    Object.entries(sourceSerialized.fields).forEach(([key, value]) => {
      let targetKey = applyKeyPrefix(prefix, key);
      if (prefix.length > 0 && targetKey === prefix) return;
      this.fields[targetKey] = LogField.fromSerialized(value);
    });

    // Merge generated parents
    sourceSerialized.generatedParents.map((key: string) => {
      this.generatedParents.add(applyKeyPrefix(prefix, key));
    });

    // Adjust timestamp range
    if (sourceSerialized.timestampRange !== null) {
      if (this.timestampRange === null) {
        this.timestampRange = [sourceSerialized.timestampRange[0], sourceSerialized.timestampRange[1]];
      } else {
        this.timestampRange = [
          Math.min(this.timestampRange[0], sourceSerialized.timestampRange[0]),
          Math.max(this.timestampRange[1], sourceSerialized.timestampRange[1])
        ];
      }
    }
    if (sourceSerialized.timestampZero !== null && sourceSerialized.timestampZero !== undefined) {
      if (this.timestampZero === null) {
        this.timestampZero = sourceSerialized.timestampZero;
      } else {
        this.timestampZero = Math.min(this.timestampZero, sourceSerialized.timestampZero);
      }
    }

    // Merge struct & proto data
    this.structDecoder = StructDecoder.fromSerialized({
      schemaStrings: {
        ...this.structDecoder.toSerialized().schemaStrings,
        ...sourceSerialized.structDecoder.schemaStrings
      },
      schemas: {
        ...this.structDecoder.toSerialized().schemas,
        ...sourceSerialized.structDecoder.schemas
      }
    });
    let protoDescriptors: any[] = [];
    this.protoDecoder.toSerialized().forEach((descriptor: any) => {
      protoDescriptors.push(descriptor);
    });
    sourceSerialized.protoDecoder.forEach((descriptor: any) => {
      protoDescriptors.push(descriptor);
    });
    this.protoDecoder = ProtoDecoder.fromSerialized(protoDescriptors);

    // Merge command schedulers
    Object.entries(source.v3CommandSchedulers).forEach(([key, scheduler]) => {
      let targetKey = applyKeyPrefix(prefix, key);
      if (prefix.length > 0 && targetKey === prefix) return;
      let commands: V3LogCommand[] = Array.from(scheduler.commands.values()).map((cmd) => ({
        id: cmd.id,
        parentId: cmd.parentId,
        name: cmd.name,
        requirements: [...cmd.requirements],
        range: [cmd.range[0] + offset, cmd.range[1] + offset],
        children: [],
        depth: cmd.depth,
        isDefaultCommand: cmd.isDefaultCommand
      }));
      this.setV3CommandScheduler(targetKey, commands);
    });

    return offset;
  }

  /** Returns a serialized version of the data from this log. */
  toSerialized(): any {
    let v3CommandSchedulers: { [key: string]: V3LogCommand[] } = {};
    Object.entries(this.v3CommandSchedulers).forEach(([key, scheduler]) => {
      v3CommandSchedulers[key] = Array.from(scheduler.commands.values()).map((cmd) => ({
        id: cmd.id,
        parentId: cmd.parentId,
        name: cmd.name,
        requirements: [...cmd.requirements],
        range: [cmd.range[0], cmd.range[1]],
        children: [],
        depth: cmd.depth,
        isDefaultCommand: cmd.isDefaultCommand
      }));
    });
    let result: any = {
      fields: {},
      generatedParents: Array.from(this.generatedParents),
      timestampRange: this.timestampRange,
      timestampZero: this.timestampZero,
      structDecoder: this.structDecoder.toSerialized(),
      protoDecoder: this.protoDecoder.toSerialized(),
      queuedStructs: this.queuedStructs,
      queuedStructArrays: this.queuedStructArrays,
      queuedProtos: this.queuedProtos,
      v3CommandSchedulers: v3CommandSchedulers
    };
    Object.entries(this.fields).forEach(([key, value]) => {
      result.fields[key] = value.toSerialized();
    });
    return result;
  }

  /** Creates a new log based on the data from `toSerialized()` */
  static fromSerialized(serializedData: any): Log {
    let log = new Log();
    Object.entries(serializedData.fields).forEach(([key, value]) => {
      log.fields[key] = LogField.fromSerialized(value);
    });
    log.generatedParents = new Set(serializedData.generatedParents);
    log.timestampRange = serializedData.timestampRange;
    log.timestampZero = serializedData.timestampZero !== undefined ? serializedData.timestampZero : null;
    log.structDecoder = StructDecoder.fromSerialized(serializedData.structDecoder);
    log.protoDecoder = ProtoDecoder.fromSerialized(serializedData.protoDecoder);
    log.queuedStructs = serializedData.queuedStructs;
    log.queuedStructArrays = serializedData.queuedStructArrays;
    log.queuedProtos = serializedData.queuedProtos;
    if (serializedData.v3CommandSchedulers) {
      Object.entries(serializedData.v3CommandSchedulers).forEach(([key, commandList]) => {
        log.setV3CommandScheduler(key, commandList as V3LogCommand[]);
      });
    }
    return log;
  }
}

type QueuedStructure = {
  key: string;
  timestamp: number;
  value: Uint8Array;
  schemaType: string;
};

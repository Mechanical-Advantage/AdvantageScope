// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { lowerBound, upperBound } from "../util";
import LoggableType from "./LoggableType";
import { logValuesEqual } from "./LogUtil";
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

/** Options for reading ranges of values from a log or log field. */
export interface LogReadOptions {
  /**
   * Optional caller UUID. For single-timestamp queries (`start === end`),
   * caches the last matched index to speed up sequential chronological lookups.
   */
  uuid?: string;

  /**
   * Sample index offset applied to the start of the returned slice (clamped to index 0).
   * For example, `-1` includes one extra sample before `start`.
   */
  startOffset?: number;

  /**
   * Whether to include duplicate sample timestamps rather than only value changes.
   */
  includeDuplicates?: boolean;
}

/**
 * Computes `[startIndex, endIndexExclusive]` for slicing a sorted `timestamps` array
 * over `[start, end]`, optionally constrained to indices `>= minIndex`.
 */
export function getTimestampRangeIndices(
  timestamps: number[],
  start: number,
  end: number,
  minIndex = 0,
  startSearchIndex = minIndex,
  startOffset?: number
): [number, number] {
  if (timestamps.length === 0 || minIndex >= timestamps.length) {
    return [0, 0];
  }

  const startUpper = upperBound(timestamps, start, startSearchIndex);
  let startIndex = Math.max(minIndex, startUpper > 0 ? startUpper - 1 : 0);
  if (startOffset !== undefined) {
    startIndex = Math.max(minIndex, startIndex + startOffset);
  }

  let endIndex: number;
  if (start === end) {
    if (startUpper === 0 || timestamps[startUpper - 1] < end) {
      endIndex = startUpper;
    } else if (startUpper === 1 || timestamps[startUpper - 2] < end) {
      endIndex = startUpper - 1;
    } else {
      endIndex = lowerBound(timestamps, end, minIndex);
    }
  } else if (end > start) {
    endIndex = lowerBound(timestamps, end, startUpper);
  } else {
    endIndex = lowerBound(timestamps, end, minIndex);
  }

  const endIndexExclusive = endIndex >= timestamps.length - 1 ? timestamps.length : endIndex + 1;
  return [startIndex, endIndexExclusive];
}

/** A full log field that contains data. */
export default class LogField {
  private type: LoggableType;
  private data: LogValueSetAny = { timestamps: [], values: [] };
  private sampleTimestamps: number[] | null = null;
  public structuredType: string | null = null;
  public wpilibType: string | null = null; // Original type from WPILOG & NT4
  public metadataString = "";
  public typeWarning = false; // Flag that there was an attempt to write a conflicting type

  // Toggles when first value is removed, useful for creating striping effects that persist as data is updated
  private stripingReference = false;

  private getRangeCache: { [id: string]: number } = {};

  constructor(type: LoggableType) {
    this.type = type;
  }

  /** Returns the constant field type. */
  getType(): LoggableType {
    return this.type;
  }

  /** Returns the value of the striping reference. */
  getStripingReference(): boolean {
    return this.stripingReference;
  }

  /** Returns the full set of ordered timestamps where the value changed. */
  getTimestamps(): number[] {
    return this.data.timestamps;
  }

  /** Returns the ordered sample timestamps, including duplicates if recorded. */
  getSampleTimestamps(start?: number, end?: number): number[] {
    const timestamps = this.sampleTimestamps !== null ? this.sampleTimestamps : this.data.timestamps;
    if (start === undefined && end === undefined) return timestamps;
    const rangeStart = start ?? -Infinity;
    const rangeEnd = end ?? Infinity;
    if (timestamps.length === 0 || rangeEnd < rangeStart) return [];
    const startIndex = lowerBound(timestamps, rangeStart);
    const endIndexExclusive = upperBound(timestamps, rangeEnd, startIndex);
    return timestamps.slice(startIndex, endIndexExclusive);
  }

  /** Shifts all timestamps in this field by the provided offset. */
  shiftTimestamps(offset: number) {
    if (offset === 0) return;
    for (let i = 0; i < this.data.timestamps.length; i++) {
      this.data.timestamps[i] += offset;
    }
    if (this.sampleTimestamps !== null) {
      for (let i = 0; i < this.sampleTimestamps.length; i++) {
        this.sampleTimestamps[i] += offset;
      }
    }
    this.getRangeCache = {};
  }

  /** Clears all data before the provided timestamp. */
  clearBeforeTime(clearTimestamp: number) {
    for (let i = 0; i < this.data.timestamps.length; i++) {
      // If there is more than 1 timestamps and if it occurs before the given timestamp, remove it
      if (this.data.timestamps.length >= 2 && this.data.timestamps[i + 1] < clearTimestamp) {
        this.stripingReference = !this.stripingReference;
        continue;
      }

      this.data.timestamps.splice(0, i);
      this.data.values.splice(0, i);
      break;
    }

    // If there are any left over timestamps, reassign the first timestamp to the given timestamp
    if (this.data.timestamps.length > 0 && this.data.timestamps[0] < clearTimestamp) {
      this.data.timestamps[0] = clearTimestamp;
    }

    // Trim sampleTimestamps in lockstep
    if (this.sampleTimestamps !== null) {
      for (let i = 0; i < this.sampleTimestamps.length; i++) {
        if (this.sampleTimestamps.length >= 2 && this.sampleTimestamps[i + 1] < clearTimestamp) {
          continue;
        }
        this.sampleTimestamps.splice(0, i);
        break;
      }
      if (this.sampleTimestamps.length > 0 && this.sampleTimestamps[0] < clearTimestamp) {
        this.sampleTimestamps[0] = clearTimestamp;
      }
      if (this.sampleTimestamps.length === this.data.timestamps.length) {
        this.sampleTimestamps = null;
      }
    }
  }

  /** Evaluates this field's deduplicated values at each timestamp in a sorted timestamp array. */
  sampleAtTimestamps(timestamps: number[]): LogValueSetAny {
    if (timestamps.length === 0 || this.data.timestamps.length === 0) {
      return { timestamps: [], values: [] };
    }
    const dataTimestamps = this.data.timestamps;
    const dataValues = this.data.values;
    let dataIndex = upperBound(dataTimestamps, timestamps[0]);
    if (dataIndex > 0) dataIndex--;
    const values = new Array(timestamps.length);
    for (let i = 0; i < timestamps.length; i++) {
      const t = timestamps[i];
      while (dataIndex < dataTimestamps.length - 1 && dataTimestamps[dataIndex + 1] <= t) {
        dataIndex++;
      }
      values[i] = dataValues[dataIndex];
    }
    return { timestamps: timestamps, values: values };
  }

  /** Returns the values in the specified timestamp range. */
  getRange(start: number, end: number, options?: LogReadOptions): LogValueSetAny {
    if (options?.includeDuplicates && this.sampleTimestamps !== null) {
      const [startIndex, endIndexExclusive] = getTimestampRangeIndices(
        this.sampleTimestamps,
        start,
        end,
        0,
        0,
        options.startOffset
      );
      return this.sampleAtTimestamps(this.sampleTimestamps.slice(startIndex, endIndexExclusive));
    }

    const uuid = options?.uuid;
    let cacheIndex: number | null = null;
    if (start === end && uuid !== undefined && uuid in this.getRangeCache) {
      cacheIndex = this.getRangeCache[uuid];
    }

    const startSearchIndex =
      cacheIndex !== null &&
      cacheIndex >= 0 &&
      cacheIndex < this.data.timestamps.length &&
      !(this.data.timestamps[cacheIndex] > start)
        ? cacheIndex + 1
        : 0;

    const [startIndex, endIndexExclusive] = getTimestampRangeIndices(
      this.data.timestamps,
      start,
      end,
      0,
      startSearchIndex,
      options?.startOffset
    );

    if (start === end && uuid !== undefined) {
      this.getRangeCache[uuid] = startIndex;
    }

    return {
      timestamps: this.data.timestamps.slice(startIndex, endIndexExclusive),
      values: this.data.values.slice(startIndex, endIndexExclusive)
    };
  }

  /** Reads a set of Raw values from the field. */
  getRaw(start: number, end: number, options?: LogReadOptions): LogValueSetRaw | undefined {
    if (this.type === LoggableType.Raw) return this.getRange(start, end, options);
  }

  /** Reads a set of Boolean values from the field. */
  getBoolean(start: number, end: number, options?: LogReadOptions): LogValueSetBoolean | undefined {
    if (this.type === LoggableType.Boolean) return this.getRange(start, end, options);
  }

  /** Reads a set of Number values from the field. */
  getNumber(start: number, end: number, options?: LogReadOptions): LogValueSetNumber | undefined {
    if (this.type === LoggableType.Number) return this.getRange(start, end, options);
  }

  /** Reads a set of String values from the field. */
  getString(start: number, end: number, options?: LogReadOptions): LogValueSetString | undefined {
    if (this.type === LoggableType.String) return this.getRange(start, end, options);
  }

  /** Reads a set of BooleanArray values from the field. */
  getBooleanArray(start: number, end: number, options?: LogReadOptions): LogValueSetBooleanArray | undefined {
    if (this.type === LoggableType.BooleanArray) return this.getRange(start, end, options);
  }

  /** Reads a set of NumberArray values from the field. */
  getNumberArray(start: number, end: number, options?: LogReadOptions): LogValueSetNumberArray | undefined {
    if (this.type === LoggableType.NumberArray) return this.getRange(start, end, options);
  }

  /** Reads a set of StringArray values from the field. */
  getStringArray(start: number, end: number, options?: LogReadOptions): LogValueSetStringArray | undefined {
    if (this.type === LoggableType.StringArray) return this.getRange(start, end, options);
  }

  /** Inserts a timestamp into the ordered sampleTimestamps array (without duplicates). */
  private insertSampleTimestamp(timestamp: number) {
    if (this.sampleTimestamps === null) {
      this.sampleTimestamps = this.data.timestamps.slice();
    }
    let sampleTimestamps = this.sampleTimestamps;
    let sampleLength = sampleTimestamps.length;
    if (sampleLength === 0 || timestamp > sampleTimestamps[sampleLength - 1]) {
      sampleTimestamps.push(timestamp);
    } else if (timestamp < sampleTimestamps[sampleLength - 1]) {
      let idx = lowerBound(sampleTimestamps, timestamp);
      if (idx === sampleLength || sampleTimestamps[idx] !== timestamp) {
        sampleTimestamps.splice(idx, 0, timestamp);
      }
    }
  }

  /** Inserts a new value at the correct index. */
  private putData(timestamp: number, value: any) {
    if (value === null) return;

    // Find position to insert based on timestamp
    let timestamps = this.data.timestamps;
    let values = this.data.values;
    let length = timestamps.length;
    if (length > 0 && timestamps[length - 1] === timestamp) {
      values[length - 1] = value;
      if (length > 1 && logValuesEqual(this.type, value, values[length - 2])) {
        this.insertSampleTimestamp(timestamp);
        timestamps.pop();
        values.pop();
      }
      return;
    }
    let insertIndex = lowerBound(timestamps, timestamp);
    if (insertIndex < length && timestamps[insertIndex] === timestamp) {
      values[insertIndex] = value;
      if (insertIndex + 1 < values.length && logValuesEqual(this.type, value, values[insertIndex + 1])) {
        this.insertSampleTimestamp(timestamps[insertIndex + 1]);
        timestamps.splice(insertIndex + 1, 1);
        values.splice(insertIndex + 1, 1);
      }
      if (insertIndex > 0 && logValuesEqual(this.type, value, values[insertIndex - 1])) {
        this.insertSampleTimestamp(timestamps[insertIndex]);
        timestamps.splice(insertIndex, 1);
        values.splice(insertIndex, 1);
      }
      return;
    }

    // Compare to adjacent values
    if (insertIndex > 0 && logValuesEqual(this.type, value, values[insertIndex - 1])) {
      // Same as the previous value: keep deduplicated data, record sample timestamp
      this.insertSampleTimestamp(timestamp);
    } else if (insertIndex < values.length && logValuesEqual(this.type, value, values[insertIndex])) {
      // Same as the next value: record sample timestamp before shifting deduplicated start timestamp
      this.insertSampleTimestamp(timestamp);
      timestamps[insertIndex] = timestamp;
    } else if (insertIndex === length) {
      // New value at the end
      timestamps.push(timestamp);
      values.push(value);
      if (this.sampleTimestamps !== null) {
        this.insertSampleTimestamp(timestamp);
      }
    } else {
      // New value in the middle
      timestamps.splice(insertIndex, 0, timestamp);
      values.splice(insertIndex, 0, value);
      if (this.sampleTimestamps !== null) {
        this.insertSampleTimestamp(timestamp);
      }
    }
  }

  /** Writes a new Raw value to the field. */
  putRaw(timestamp: number, value: Uint8Array) {
    if (this.type === LoggableType.Raw) {
      this.putData(timestamp, value);
    } else this.typeWarning = true;
  }

  /** Writes a new Boolean value to the field. */
  putBoolean(timestamp: number, value: boolean) {
    if (this.type === LoggableType.Boolean) {
      this.putData(timestamp, value);
    } else this.typeWarning = true;
  }

  /** Writes a new Number value to the field. */
  putNumber(timestamp: number, value: number) {
    if (this.type === LoggableType.Number) {
      this.putData(timestamp, value);
    } else this.typeWarning = true;
  }

  /** Writes a new String value to the field. */
  putString(timestamp: number, value: string) {
    if (this.type === LoggableType.String) {
      this.putData(timestamp, value);
    } else this.typeWarning = true;
  }

  /** Writes a new BooleanArray value to the field. */
  putBooleanArray(timestamp: number, value: boolean[]) {
    if (this.type === LoggableType.BooleanArray) {
      this.putData(timestamp, value);
    } else this.typeWarning = true;
  }

  /** Writes a new NumberArray value to the field. */
  putNumberArray(timestamp: number, value: number[]) {
    if (this.type === LoggableType.NumberArray) {
      this.putData(timestamp, value);
    } else this.typeWarning = true;
  }

  /** Writes a new StringArray value to the field. */
  putStringArray(timestamp: number, value: string[]) {
    if (this.type === LoggableType.StringArray) {
      this.putData(timestamp, value);
    } else this.typeWarning = true;
  }

  /** Returns a serialized version of the data from this field. */
  toSerialized(): any {
    return {
      type: this.type,
      timestamps: this.data.timestamps,
      values: this.data.values,
      sampleTimestamps: this.sampleTimestamps,
      structuredType: this.structuredType,
      wpilibType: this.wpilibType,
      metadataString: this.metadataString,
      stripingReference: this.stripingReference,
      typeWarning: this.typeWarning
    };
  }

  /** Creates a new field based on the data from `toSerialized()` */
  static fromSerialized(serializedData: any) {
    let field = new LogField(serializedData.type);
    field.data = {
      timestamps: serializedData.timestamps,
      values: serializedData.values
    };
    field.sampleTimestamps = serializedData.sampleTimestamps ?? null;
    field.structuredType = serializedData.structuredType;
    field.wpilibType = serializedData.wpilibType;
    field.metadataString = serializedData.metadataString;
    field.stripingReference = serializedData.stripingReference;
    field.typeWarning = serializedData.typeWarning;
    return field;
  }
}

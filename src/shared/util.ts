// Copyright (c) 2021-2027 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

/** Checks whether two arrays are equal. */
export function arraysEqual(a: any[], b: any[]): boolean {
  return (
    a.length === b.length &&
    a.every((value, index) => {
      return value === b[index];
    })
  );
}

/**
 * Returns the first index `i >= startIndex` in a sorted array where `array[i] >= target`,
 * or `array.length` if no such element exists.
 */
export function lowerBound(array: number[], target: number, startIndex = 0): number {
  let length = array.length;
  if (length === 0 || startIndex >= length || !(array[length - 1] >= target)) {
    return length;
  }
  if (startIndex > 0) {
    if (array[startIndex] >= target) {
      return startIndex;
    }
    if (startIndex + 1 < length && array[startIndex + 1] >= target) {
      return startIndex + 1;
    }
  }
  let low = startIndex;
  let high = length - 1;
  while (low < high) {
    let mid = (low + high) >>> 1;
    if (array[mid] >= target) {
      high = mid;
    } else {
      low = mid + 1;
    }
  }
  return low;
}

/**
 * Returns the first index `i >= startIndex` in a sorted array where `array[i] > target`,
 * or `array.length` if no such element exists.
 */
export function upperBound(array: number[], target: number, startIndex = 0): number {
  let length = array.length;
  if (length === 0 || startIndex >= length || !(array[length - 1] > target)) {
    return length;
  }
  if (startIndex > 0) {
    if (array[startIndex] > target) {
      return startIndex;
    }
    if (startIndex + 1 < length && array[startIndex + 1] > target) {
      return startIndex + 1;
    }
  }
  let low = startIndex;
  let high = length - 1;
  while (low < high) {
    let mid = (low + high) >>> 1;
    if (array[mid] > target) {
      high = mid;
    } else {
      low = mid + 1;
    }
  }
  return low;
}

/** Checks whether two sets are equal. */
export function setsEqual(a: Set<any>, b: Set<any>): boolean {
  return (
    a.size === b.size &&
    Array.from(a).every((value) => {
      return b.has(value);
    })
  );
}

/** Checks whether all values in an array match the given type. */
export function checkArrayType(value: unknown, type: string): boolean {
  if (!Array.isArray(value)) return false;
  return value.every((item) => typeof item === type);
}

/** Creates a deep copy of an object by converting to and from JSON. */
export function jsonCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

/** Returns the HTML encoded version of a string. */
export function htmlEncode(text: string): string {
  return text.replace(/[\u00A0-\u9999<>\&]/g, (i) => {
    return "&#" + i.charCodeAt(0) + ";";
  });
}

/** Returns an array of ascending integers with the specified length. */
export function indexArray(length: number): number[] {
  return Array.from({ length: length }, (_, i) => i);
}

/** Returns whether the character at the specified index is capitalized. */
export function charIsCapital(input: string, index: number): boolean {
  let char = input.charAt(index);
  return char === char.toUpperCase();
}

/** Calculates a mock progress value. */
export function calcMockProgress(time: number, maxPercent = 0.6): number {
  // https://www.desmos.com/calculator/86u4rnu8ob
  return maxPercent - maxPercent / (0.1 * time + 1);
}

/** Adjust the brightness of a HEX color.*/
export function shiftColor(color: string, shift: number): string {
  let colorHexArray = color.slice(1).match(/.{1,2}/g);
  let colorArray = [0, 0, 0];
  if (colorHexArray !== null)
    colorArray = [parseInt(colorHexArray[0], 16), parseInt(colorHexArray[1], 16), parseInt(colorHexArray[2], 16)];
  let shiftedColorArray = colorArray.map((x) => {
    x += shift;
    if (x < 0) x = 0;
    if (x > 255) x = 255;
    return x;
  });
  return "rgb(" + shiftedColorArray.toString() + ")";
}

/** Pad a number with zeroes up to the specified length. */
export function zfill(number: string, length: number): string {
  while (number.length < length) {
    number = "0" + number;
  }
  return number;
}

/** Cleans up floating point errors. */
export function cleanFloat(float: number) {
  let output = Math.round(float * 1e6) / 1e6;
  if (output === -0) output = 0;
  return output;
}

const timeWithMSFormatter = new Intl.NumberFormat(undefined, {
  useGrouping: false,
  minimumFractionDigits: 3,
  maximumFractionDigits: 3
});

/** Formats a time with milliseconds using three decimal places. */
export function formatTimeWithMS(time: number): string {
  return timeWithMSFormatter.format(time);
}

/** Formats a number according to the current locale. */
export function formatNumber(value: number, fractionDigits?: number): string {
  if (fractionDigits === undefined) {
    return value.toLocaleString(undefined, { useGrouping: false, maximumFractionDigits: 20 });
  } else {
    return value.toLocaleString(undefined, {
      useGrouping: false,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits
    });
  }
}

/** Formats a number for general display, choosing scientific or fixed notation based on magnitude. */
export function formatNumberAuto(value: number): string {
  if (Math.abs(value) < 1e-9) {
    return (0).toLocaleString(undefined, { useGrouping: false });
  } else if (Math.abs(value) >= 1e5 || Math.abs(value) < 1e-3) {
    return value
      .toLocaleString(undefined, {
        useGrouping: false,
        notation: "scientific",
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
      })
      .toLowerCase();
  } else if (value % 1 === 0) {
    return value.toLocaleString(undefined, { useGrouping: false });
  } else {
    return value.toLocaleString(undefined, {
      useGrouping: false,
      minimumFractionDigits: 3,
      maximumFractionDigits: 3
    });
  }
}

/** Formats a date to YYYY-MM-DD in local time. */
export function formatDate(date: Date = new Date()): string {
  let year = date.getFullYear().toString();
  let month = (date.getMonth() + 1).toString().padStart(2, "0");
  let day = date.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Converts a value between two ranges. */
export function scaleValue(value: number, oldRange: [number, number], newRange: [number, number]): number {
  return ((value - oldRange[0]) / (oldRange[1] - oldRange[0])) * (newRange[1] - newRange[0]) + newRange[0];
}

/** Converts a value between two ranges. */
export function scaleValueClamped(value: number, oldRange: [number, number], newRange: [number, number]): number {
  return (
    clampValue((value - oldRange[0]) / (oldRange[1] - oldRange[0]), 0, 1) * (newRange[1] - newRange[0]) + newRange[0]
  );
}

/** Converts a value between two ranges, with caching for better performance. */
export class ValueScaler {
  private a: number;
  private b: number;

  constructor(oldRange: [number, number], newRange: [number, number]) {
    this.a = (newRange[1] - newRange[0]) / (oldRange[1] - oldRange[0]);
    this.b = newRange[0] - this.a * oldRange[0];
  }

  calculate(value: number): number {
    return value * this.a + this.b;
  }
}

/** Clamps a value to a range. */
export function clampValue(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Applys a transform to a pixel value.
 * @param originPx The origin pixel in image coordinates.
 * @param rotationRadians The rotation around the origin pixel (CCW positive).
 * @param relativePx The relative pixel coordinate in standard coordinates.
 * @returns The transformed pixel in image coordinates.
 */
export function transformPx(
  originPx: [number, number],
  rotationRadians: number,
  relativePx: [number, number]
): [number, number] {
  let hypot = Math.hypot(relativePx[0], relativePx[1]);
  let newAngle = Math.atan2(relativePx[1], relativePx[0]) + rotationRadians;
  return [originPx[0] + Math.cos(newAngle) * hypot, originPx[1] - Math.sin(newAngle) * hypot];
}

/** Wraps a radian value to a range of negative pi to pi. */
export function wrapRadians(radians: number): number {
  let wrapped = (radians + Math.PI) % (2 * Math.PI);
  if (wrapped > 0) {
    return wrapped - Math.PI;
  } else {
    return wrapped + Math.PI;
  }
}

/** Generates a random string of characters. */
export function createUUID(): string {
  let outString: string = "";
  let inOptions: string = "abcdefghijklmnopqrstuvwxyz0123456789";

  for (let i = 0; i < 32; i++) {
    outString += inOptions.charAt(Math.floor(Math.random() * inOptions.length));
  }

  return outString;
}

/** Combines arrays of raw data. */
export function concatBuffers(arrays: Uint8Array[]): Uint8Array {
  let size = 0;
  arrays.forEach((array) => {
    size += array.byteLength;
  });
  let result = new Uint8Array(size);
  let position = 0;
  arrays.forEach((array) => {
    result.set(array, position);
    position += array.byteLength;
  });
  return result;
}

export function calcAxisStepSize(dataRange: [number, number], pixelRange: number, stepSizeTarget: number): number {
  let stepCount = pixelRange / stepSizeTarget;
  let stepValueApprox = (dataRange[1] - dataRange[0]) / stepCount;
  let roundBase = 10 ** Math.floor(Math.log10(stepValueApprox));
  let multiplierLookup = [0, 1, 2, 2, 5, 5, 5, 5, 5, 10, 10]; // Use friendly numbers if possible
  return roundBase * multiplierLookup[Math.round(stepValueApprox / roundBase)];
}

/** Calculates the number of decimal places needed to display axis labels for a given step size. */
export function calcAxisFractionDigits(stepSize: number): number {
  if (!Number.isFinite(stepSize) || stepSize <= 0) {
    return 3;
  }
  return clampValue(-Math.floor(Math.log10(stepSize)), 0, 20);
}

export function getSpiralIndex(x: number, y: number): number {
  // https://stackoverflow.com/questions/9970134/get-spiral-index-from-location

  type Point = { x: number; y: number };

  const interior = (p: Point): number => {
    let a = Math.max(Math.abs(p.x), Math.abs(p.y));
    return (2 * a - 1) * (2 * a - 1);
  };

  const startPoint = (p: Point): Point => {
    let a = Math.max(Math.abs(p.x), Math.abs(p.y));
    return {
      x: a,
      y: -(a - 1)
    };
  };

  const offsetFirstRow = (pStart: Point, p: Point): number => {
    return p.y - pStart.y + 1;
  };

  let current = { x: x, y: y };
  let a = Math.max(Math.abs(current.x), Math.abs(current.y));
  let offset = 0;
  let interiorCount = interior(current);
  let start = startPoint(current);

  if (current.x === a && current.y >= start.y) {
    offset = offsetFirstRow(start, current);
    return offset + interiorCount;
  } else if (current.y === a) {
    let start2 = { x: a, y: a };
    let off1 = offsetFirstRow(start, start2);
    let off2 = start2.x - current.x;
    offset = off1 + off2;
    return offset + interiorCount;
  } else if (current.x === -a) {
    let start2 = { x: a, y: a };
    let off1 = offsetFirstRow(start, start2);
    let start3 = { x: -a, y: a };
    let off2 = start2.x - start3.x;
    let off3 = start3.y - current.y;
    offset = off1 + off2 + off3;
    return offset + interiorCount;
  } else {
    let start2 = { x: a, y: a };
    let off1 = offsetFirstRow(start, start2);
    let start3 = { x: -a, y: a };
    let off2 = start2.x - start3.x;
    let off3 = start3.y - current.y;
    let start4 = { x: -a, y: -a };
    let off4 = current.x - start4.x;
    offset = off1 + off2 + off3 + off4;
    return interiorCount + offset;
  }
}

/**
 * Localizes an online documentation URL by appending the language code if not English.
 * @param url The documentation URL (must start with https://docs.advantagescope.org)
 * @param lang The language code (e.g., "en-US", "es-419")
 */
export function getDocsUrl(url: string, lang: string): string {
  if (lang === "en-US") {
    return url;
  }
  return url.replace("https://docs.advantagescope.org", `https://docs.advantagescope.org/${lang}`);
}

/**
 * Localizes a WPILib documentation URL based on the current language.
 * @param url The WPILib documentation URL (e.g. https://docs.wpilib.org)
 * @param lang The language code (e.g. "es-419", "fr")
 */
export function getWpilibDocsUrl(url: string, lang: string): string {
  const wpilibLangMap: Record<string, string> = {
    "es-419": "es",
    fr: "fr",
    he: "he",
    "pt-BR": "pt",
    tr: "tr",
    "zh-CN": "zh-cn",
    "zh-TW": "zh-cn"
  };
  const wpilibLang = wpilibLangMap[lang];
  if (wpilibLang) {
    if (url === "https://docs.wpilib.org" || url === "https://docs.wpilib.org/") {
      return `https://docs.wpilib.org/${wpilibLang}/stable/index.html`;
    }
    return url.replace("https://docs.wpilib.org/en/", `https://docs.wpilib.org/${wpilibLang}/`);
  }
  return url;
}

/** Returns whether the application is currently using dark theme. */
export function isDarkTheme(): boolean {
  return document.documentElement.classList.contains("dark");
}

const DS_LOG_EXTRA_HEADER = new TextEncoder().encode("DS Log File");
export const DS_LOG_HEADER_LENGTH = 12 + DS_LOG_EXTRA_HEADER.length;

/** Returns whether the given WPILOG file header bytes belong to a FIRST Driver Station log. */
export function isDsLogHeader(header: Uint8Array): boolean {
  if (header.length < DS_LOG_HEADER_LENGTH) return false;
  if (
    header[0] !== 0x57 || // W
    header[1] !== 0x50 || // P
    header[2] !== 0x49 || // I
    header[3] !== 0x4c || // L
    header[4] !== 0x4f || // O
    header[5] !== 0x47 // G
  ) {
    return false;
  }
  if (header[7] !== 1) return false;
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  if (view.getUint32(8, true) !== DS_LOG_EXTRA_HEADER.length) return false;
  for (let i = 0; i < DS_LOG_EXTRA_HEADER.length; i++) {
    if (header[12 + i] !== DS_LOG_EXTRA_HEADER[i]) return false;
  }
  return true;
}

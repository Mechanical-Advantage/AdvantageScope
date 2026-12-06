// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import LineGraphFilter from "./LineGraphFilter";
import { charIsCapital } from "./util";

export namespace Units {
  export type UnitConfig = {
    value: number;
    names: string[];
  };

  export type UnitCollection = {
    [id: string]: UnitConfig;
  };

  export const UNIT_GROUPS: { [id: string]: UnitCollection } = {
    length: {
      meters: {
        value: 1,
        names: ["m", "meter", "meters", "metre", "metres"]
      },
      inches: {
        value: 1 / 0.0254,
        names: ["in", "inch", "inches"]
      },
      millimeters: {
        value: 1000,
        names: ["mm", "millimeter", "millimeters", "millimetre", "millimetres"]
      },
      centimeters: {
        value: 100,
        names: ["cm", "centimeter", "centimeters", "centimetre", "centimetres"]
      },
      kilometers: {
        value: 0.001,
        names: ["km", "kilometer", "kilometers", "kilometre", "kilometres"]
      },
      feet: {
        value: 1 / (0.0254 * 12),
        names: ["ft", "foot", "feet"]
      },
      yards: {
        value: 1 / (0.0254 * 12 * 3),
        names: ["yd", "yard", "yards"]
      },
      miles: {
        value: 1 / (0.0254 * 12 * 3 * 1760),
        names: ["mi", "mile", "miles"]
      }
    },
    angle: {
      radians: {
        value: 1,
        names: ["rad", "rads", "radian", "radians"]
      },
      degrees: {
        value: 180 / Math.PI,
        names: ["°", "deg", "degs", "degree", "degrees"]
      },
      rotations: {
        value: 1 / (Math.PI * 2),
        names: ["rot", "rots", "rotation", "rotations"]
      }
    },
    velocity: {
      metersPerSecond: {
        value: 1,
        names: [
          "mps",
          "meterpersec",
          "meter per sec",
          "meterspersec",
          "meters per sec",
          "meterpersecond",
          "meter per second",
          "meterspersecond",
          "meters per second",
          "metrepersec",
          "metre per sec",
          "metrespersec",
          "metres per sec",
          "metrepersecond",
          "metre per second",
          "metrespersecond",
          "metres per second",
          "m/s" // WPILib unit name
        ]
      },
      inchesPerSecond: {
        value: 1 / 0.0254,
        names: ["inch per sec", "inches per sec", "inch per second", "inches per second", "in per sec", "in per second"]
      },
      feetPerSecond: {
        value: 1 / (0.0254 * 12),
        names: [
          "fps",
          "ftps",
          "foot per sec",
          "feet per sec",
          "foot per second",
          "feet per second",
          "ft per sec",
          "ft per second"
        ]
      },
      milesPerHour: {
        value: 3600 / (0.0254 * 12 * 3 * 1760),
        names: ["mph", "mile per hour", "miles per hour", "mi per hour"]
      },
      kilometersPerHour: {
        value: 3600 / 1000,
        names: [
          "kph",
          "kilometer per hour",
          "kilometers per hour",
          "ki per hour",
          "kilometre per hour",
          "kilometres per hour"
        ]
      }
    },
    angularVelocity: {
      radiansPerSecond: {
        value: 1,
        names: [
          "radian per sec",
          "radians per sec",
          "radian per second",
          "radians per second",
          "rad per sec",
          "rad per second",
          "rads per sec",
          "rads per second",
          "rad/s" // WPILib unit name
        ]
      },
      degreesPerSecond: {
        value: 180 / Math.PI,
        names: [
          "dps",
          "degree per sec",
          "degrees per sec",
          "degree per second",
          "degrees per second",
          "deg per sec",
          "deg per second",
          "degs per sec",
          "degs per second"
        ]
      },
      rotationsPerSecond: {
        value: 1 / (Math.PI * 2),
        names: [
          "rps",
          "rotation per sec",
          "rotations per sec",
          "rotation per second",
          "rotations per second",
          "rot per sec",
          "rot per second",
          "rots per sec",
          "rots per second"
        ]
      },
      rotationsPerMinute: {
        value: 60 / (Math.PI * 2),
        names: [
          "rpm",
          "rotation per min",
          "rotations per min",
          "rotation per minute",
          "rotations per minute",
          "rot per min",
          "rot per minute",
          "rots per min",
          "rots per minute"
        ]
      }
    },
    acceleration: {
      metersPerSecondSquared: {
        value: 1,
        names: [
          "mps 2",
          "mps2",
          "mps²",
          "meter per sec 2",
          "meters per sec 2",
          "meter per sec2",
          "meters per sec2",
          "meter per sec²",
          "meters per sec²",
          "meter per sec squared",
          "meters per sec squared",
          "meter per sec per sec",
          "meters per sec per sec",
          "meter per second 2",
          "meters per second 2",
          "meter per second2",
          "meters per second2",
          "meter per second²",
          "meters per second²",
          "meter per second squared",
          "meters per second squared",
          "meter per second per second",
          "meters per second per second",
          "metre per sec 2",
          "metres per sec 2",
          "metre per sec2",
          "metres per sec2",
          "metre per sec²",
          "metres per sec²",
          "metre per sec squared",
          "metres per sec squared",
          "metre per sec per sec",
          "metres per sec per sec",
          "metre per second 2",
          "metres per second 2",
          "metre per second2",
          "metres per second2",
          "metre per second²",
          "metres per second²",
          "metre per second squared",
          "metres per second squared",
          "metre per second per second",
          "metres per second per second",
          "m/s/s" // WPILib unit name
        ]
      },
      inchesPerSecondSquared: {
        value: 1 / 0.0254,
        names: [
          "ips 2",
          "ips2",
          "ips²",
          "inch per sec 2",
          "inches per sec 2",
          "inch per sec2",
          "inches per sec2",
          "inch per sec²",
          "inches per sec²",
          "inch per sec squared",
          "inches per sec squared",
          "inch per sec per sec",
          "inches per sec per sec",
          "in per sec 2",
          "in per sec2",
          "in per sec²",
          "in per sec squared",
          "in per sec per sec",
          "inch per second 2",
          "inches per second 2",
          "inch per second2",
          "inches per second2",
          "inch per second²",
          "inches per second²",
          "inch per second squared",
          "inches per second squared",
          "inch per second per second",
          "inches per second per second",
          "in per second 2",
          "in per second2",
          "in per second²",
          "in per second squared",
          "in per second per second"
        ]
      },
      feetPerSecondSquared: {
        value: 1 / (0.0254 * 12),
        names: [
          "fps 2",
          "fps2",
          "fps²",
          "foot per sec 2",
          "feet per sec 2",
          "foot per sec2",
          "feet per sec2",
          "foot per sec²",
          "feet per sec²",
          "foot per sec squared",
          "feet per sec squared",
          "foot per sec per sec",
          "feet per sec per sec",
          "ft per sec 2",
          "ft per sec2",
          "ft per sec²",
          "ft per sec squared",
          "ft per sec per sec",
          "foot per second 2",
          "feet per second 2",
          "foot per second2",
          "feet per second2",
          "foot per second²",
          "feet per second²",
          "foot per second squared",
          "feet per second squared",
          "foot per second per second",
          "foot per second per second",
          "ft per second 2",
          "ft per second2",
          "ft per second²",
          "ft per second squared",
          "ft per second per second"
        ]
      },
      standardGravity: {
        value: 1 / 9.80665,
        names: ["g", "gravity", "gs"]
      }
    },
    angularAcceleration: {
      radiansPerSecondSquared: {
        value: 1,
        names: [
          "radian per sec 2",
          "radians per sec 2",
          "radian per sec2",
          "radians per sec2",
          "radian per sec²",
          "radians per sec²",
          "radian per sec squared",
          "radians per sec squared",
          "radian per sec per sec",
          "radians per sec per sec",
          "rad per sec 2",
          "rad per sec2",
          "rad per sec²",
          "rad per sec squared",
          "rad per sec per sec",
          "rads per sec 2",
          "rads per sec2",
          "rads per sec²",
          "rads per sec squared",
          "rads per sec per sec",
          "radian per second 2",
          "radians per second 2",
          "radian per second2",
          "radians per second2",
          "radian per second²",
          "radians per second²",
          "radian per second squared",
          "radians per second squared",
          "radian per second per second",
          "radians per second per second",
          "rad per second 2",
          "rad per second2",
          "rad per second²",
          "rad per second squared",
          "rad per second per second",
          "rads per second 2",
          "rads per second2",
          "rads per second²",
          "rads per second squared",
          "rads per second per second",
          "rad/s/s" // WPILib unit name
        ]
      },
      degreesPerSecondSquared: {
        value: 180 / Math.PI,
        names: [
          "dps 2",
          "dps2",
          "dps²",
          "degree per sec 2",
          "degrees per sec 2",
          "degree per sec2",
          "degrees per sec2",
          "degree per sec²",
          "degrees per sec²",
          "degree per sec squared",
          "degrees per sec squared",
          "degree per sec per sec",
          "degrees per sec per sec",
          "deg per sec 2",
          "deg per sec2",
          "deg per sec²",
          "deg per sec squared",
          "deg per sec per sec",
          "degs per sec 2",
          "degs per sec2",
          "degs per sec²",
          "degs per sec squared",
          "degs per sec per sec",
          "degree per second 2",
          "degrees per second 2",
          "degree per second2",
          "degrees per second2",
          "degree per second²",
          "degrees per second²",
          "degree per second squared",
          "degrees per second squared",
          "degree per second per second",
          "degrees per second per second",
          "deg per second 2",
          "deg per second2",
          "deg per second²",
          "deg per second squared",
          "deg per second per second",
          "degs per second 2",
          "degs per second2",
          "degs per second²",
          "degs per second squared",
          "degs per second per second"
        ]
      },
      rotationsPerSecondSquared: {
        value: 1 / (Math.PI * 2),
        names: [
          "rps 2",
          "rps2",
          "rps²",
          "rotation per sec 2",
          "rotations per sec 2",
          "rotation per sec2",
          "rotations per sec2",
          "rotation per sec²",
          "rotations per sec²",
          "rotation per sec squared",
          "rotations per sec squared",
          "rotation per sec per sec",
          "rotations per sec per sec",
          "rot per sec 2",
          "rot per sec2",
          "rot per sec²",
          "rot per sec squared",
          "rot per sec per sec",
          "rots per sec 2",
          "rots per sec2",
          "rots per sec²",
          "rots per sec squared",
          "rots per sec per sec",
          "rotation per second 2",
          "rotations per second 2",
          "rotation per second2",
          "rotations per second2",
          "rotation per second²",
          "rotations per second²",
          "rotation per second squared",
          "rotation per second squared",
          "rotation per second per second",
          "rotations per second per second",
          "rot per second 2",
          "rot per second2",
          "rot per second²",
          "rot per second squared",
          "rot per second per second",
          "rots per second 2",
          "rots per second2",
          "rots per second²",
          "rots per second squared",
          "rots per second per second"
        ]
      }
    },
    time: {
      seconds: {
        value: 1,
        names: ["s", "sec", "secs", "second", "seconds"]
      },
      milliseconds: {
        value: 1000,
        names: ["ms", "msec", "msecs", "milli", "millis", "millisecond", "milliseconds"]
      },
      microseconds: {
        value: 1000000,
        names: ["us", "usec", "usecs", "micro", "micros", "microsecond", "microseconds"]
      },
      nanoseconds: {
        value: 1000000000,
        names: ["ns", "nsec", "nsecs", "nano", "nanos", "nanosecond", "nanoseconds"]
      },
      minutes: {
        value: 1 / 60,
        names: ["min", "mins", "minute", "minutes"]
      },
      hours: {
        value: 1 / 3600,
        names: ["hr", "hrs", "hour", "hours"]
      },
      days: {
        value: 1 / 86400,
        names: ["day", "days"]
      }
    },
    bytes: {
      bytes: {
        value: 1,
        names: ["byte", "bytes"]
      },
      kilobytes: {
        value: 1 / 1024,
        names: ["kb", "kilobyte", "kilobytes"]
      },
      megabytes: {
        value: 1 / (1024 * 1024),
        names: ["mb", "megabyte", "megabytes"]
      },
      gigabytes: {
        value: 1 / (1024 * 1024 * 1024),
        names: ["gb", "gigabyte", "gigabytes"]
      },
      terabytes: {
        value: 1 / (1024 * 1024 * 1024 * 1024),
        names: ["tb", "terabyte", "terabytes"]
      }
    },
    bandwidth: {
      bitsPerSecond: {
        value: 1,
        names: ["bps", "bit per second", "bits per second"]
      },
      bytesPerSecond: {
        value: 1 / 8,
        names: ["Bps", "byte per second", "bytes per second"]
      },
      kilobitsPerSecond: {
        value: 1 / 1024,
        names: ["Kbps", "kilobit per second", "kilobits per second"]
      },
      kilobytesPerSecond: {
        value: 1 / (1024 * 8),
        names: ["KBps", "kilobyte per second", "kilobytes per second"]
      },
      megabitsPerSecond: {
        value: 1 / (1024 * 1024),
        names: ["Mbps", "megabit per second", "megabits per second"]
      },
      megabytesPerSecond: {
        value: 1 / (1024 * 1024 * 8),
        names: ["MBps", "megabyte per second", "megabytes per second"]
      },
      gigabitsPerSecond: {
        value: 1 / (1024 * 1024 * 1024),
        names: ["Gbps", "gigabit per second", "gigabits per second"]
      },
      gigabytesPerSecond: {
        value: 1 / (1024 * 1024 * 1024 * 8),
        names: ["GBps", "gigabyte per second", "gigabytes per second"]
      },
      terabitsPerSecond: {
        value: 1 / (1024 * 1024 * 1024 * 1024),
        names: ["Tbps", "terabit per second", "terabits per second"]
      },
      terabytesPerSecond: {
        value: 1 / (1024 * 1024 * 1024 * 1024 * 8),
        names: ["TBps", "terabyte per second", "terabytes per second"]
      }
    },
    frequency: {
      hertz: {
        value: 1,
        names: [
          "hz",
          "hertz",
          "frequency",
          "<?>/s" // WPILib unit name
        ]
      },
      kilohertz: {
        value: 1e-3,
        names: ["khz", "kilohertz"]
      },
      megahertz: {
        value: 1e-6,
        names: ["mhz", "megahertz"]
      }
    },
    ratio: {
      ratio: {
        value: 1,
        names: ["ratio", "ratios", "fraction", "proportion", "duty cycle", "dutycycle", "<?>"]
      },
      percent: {
        value: 100,
        names: ["%", "pct", "pcts", "percent", "percentage", "percents", "percentages"]
      }
    },
    temperature: {
      celsius: {
        value: 1,
        names: ["c", "°c", "\u2103", "celsius", "celcius"] // Includes common misspelling
      },
      fahrenheit: {
        value: 1, // Requires custom conversion
        names: ["f", "°f", "\u2109", "fahrenheit"]
      },
      kelvin: {
        value: 1, // Requires custom conversion
        names: ["k", "\u212A", "kelvin"]
      }
    },
    voltage: {
      volts: {
        value: 1,
        names: ["v", "volt", "volts", "voltage"]
      },
      millivolts: {
        value: 1000,
        names: ["mv", "millivolt", "millivolts"]
      }
    },
    current: {
      amps: {
        value: 1,
        names: ["a", "amp", "amps", "amperage", "current"]
      },
      milliamps: {
        value: 1000,
        names: ["ma", "milliamp", "milliamps"]
      }
    },
    power: {
      watts: {
        value: 1,
        names: [
          "w",
          "watt",
          "watts",
          "power",
          "j/s" // WPILib unit name
        ]
      },
      milliwatts: {
        value: 1000,
        names: ["mw", "milliwatt", "milliwatts"]
      },
      kilowatts: {
        value: 0.001,
        names: ["kw", "kilowatt", "kilowatts"]
      },
      horsepower: {
        value: 1 / 745.6998715822702,
        names: ["hp", "horsepower"]
      }
    },
    energy: {
      joules: {
        value: 1,
        names: ["j", "joule", "joules"]
      },
      wattHours: {
        value: 1 / 3600,
        names: ["wh", "watt hour", "watt hours"]
      },
      calories: {
        value: 1 / 4.184,
        names: ["cal", "calorie", "calories"]
      },
      potatoes: {
        value: 1 / 4.184 / 1000 / 110,
        names: ["pot", "potato", "potatoes"]
      }
    }
  };

  export const STRUCT_UNITS: { [key: string]: { [key: string]: string } } = {
    Rotation2d: {
      value: "radians"
    },
    Translation2d: {
      x: "meters",
      y: "meters"
    },
    Translation3d: {
      x: "meters",
      y: "meters",
      z: "meters"
    },
    Twist2d: {
      dx: "meters",
      dy: "meters",
      dtheta: "radians"
    },
    Twist3d: {
      dx: "meters",
      dy: "meters",
      dz: "meters",
      rx: "radians",
      ry: "radians",
      rz: "radians"
    },
    ChassisVelocities: {
      vx: "metersPerSecond",
      vy: "metersPerSecond",
      omega: "radiansPerSecond"
    },
    ChassisSpeeds: {
      vx: "metersPerSecond",
      vy: "metersPerSecond",
      omega: "radiansPerSecond"
    },
    ChassisAccelerations: {
      ax: "metersPerSecondSquared",
      ay: "metersPerSecondSquared",
      alpha: "radiansPerSecondSquared"
    },
    DifferentialDriveKinematics: {
      track_width: "meters"
    },
    DifferentialDriveWheelPositions: {
      left: "meters",
      right: "meters"
    },
    DifferentialDriveWheelVelocities: {
      left: "metersPerSecond",
      right: "metersPerSecond"
    },
    DifferentialDriveWheelSpeeds: {
      left: "metersPerSecond",
      right: "metersPerSecond"
    },
    DifferentialDriveWheelAccelerations: {
      left: "metersPerSecondSquared",
      right: "metersPerSecondSquared"
    },
    DifferentialDriveWheelVoltages: {
      left: "volts",
      right: "volts"
    },
    MecanumDriveWheelPositions: {
      front_left: "meters",
      front_right: "meters",
      rear_left: "meters",
      rear_right: "meters"
    },
    MecanumDriveWheelVelocities: {
      front_left: "metersPerSecond",
      front_right: "metersPerSecond",
      rear_left: "metersPerSecond",
      rear_right: "metersPerSecond"
    },
    MecanumDriveWheelSpeeds: {
      front_left: "metersPerSecond",
      front_right: "metersPerSecond",
      rear_left: "metersPerSecond",
      rear_right: "metersPerSecond"
    },
    MecanumDriveWheelAccelerations: {
      front_left: "metersPerSecondSquared",
      front_right: "metersPerSecondSquared",
      rear_left: "metersPerSecondSquared",
      rear_right: "metersPerSecondSquared"
    },
    SwerveModulePosition: {
      distance: "meters"
    },
    SwerveModuleVelocity: {
      velocity: "metersPerSecond",
      speed: "metersPerSecond"
    },
    SwerveModuleState: {
      speed: "metersPerSecond"
    },
    SwerveModuleAcceleration: {
      acceleration: "metersPerSecondSquared",
      speed: "metersPerSecondSquared"
    },
    ArmFeedforward: {
      dt: "seconds"
    },
    ElevatorFeedforward: {
      dt: "seconds"
    },
    SimpleMotorFeedforward: {
      dt: "seconds"
    },
    DCMotor: {
      nominal_voltage: "volts",
      stall_current: "amps",
      free_current: "amps",
      free_speed: "radiansPerSecond"
    }
  };

  export const DS_FIELD_UNITS: { [key: string]: string } = {
    "DS:/Dscomm/Status/Power/Battery": "volts",
    "DS:/Dscomm/Status/Resources/CPU": "percent",
    "DS:/Dscomm/Status/Resources/FreeMemory": "bytes",
    "DS:/Dscomm/Status/Resources/FreeStorage": "bytes",
    "DS:/Dscomm/Status/Resources/CanBusUtilizations": "percent",
    "DS:/Dscomm/Status/DriverStation/DsCpuUtilization": "percent",
    "DS:/Dscomm/Status/DriverStation/DsMemoryUtilization": "percent",
    "DS:/Dscomm/Status/DriverStation/DsBattery": "percent",
    "DS:/Dscomm/Status/DriverStation/GarbageCollection/GcDeltaTimeUs": "microseconds",
    "DS:/Dscomm/Status/Timing/AveragePacketTime": "microseconds",
    "DS:/Dscomm/Status/Timing/ComputedDelay": "microseconds",
    "DS:/Dscomm/Status/Timing/DirectRtt": "microseconds",
    "DS:/Dscomm/Status/Timing/LoopDelta": "microseconds",
    "DS:/Dscomm/Status/Timing/LoopTime": "microseconds",
    "DS:/Dscomm/Status/Timing/PacketTime": "microseconds",
    "DS:/Dscomm/Status/Timing/Rtt": "microseconds",
    "DS:/Dscomm/Status/Timing/UiLoopDelta": "microseconds",
    "DS:/Dscomm/Status/Timing/UiLoopTime": "microseconds",
    "DS:/Dscomm/Status/Robot/RobotUpTime": "seconds",
    "DS:/Dscomm/Status/Robot/RobotCodeUpTime": "seconds",
    "DS:/Dscomm/Control/Robot/ControlData/MatchTime": "seconds"
  };

  export const ALL_UNITS: UnitCollection = Object.assign({}, ...Object.values(UNIT_GROUPS));

  export function convert(value: number, from: string, to: string): number {
    if (!(from in ALL_UNITS && to in ALL_UNITS)) throw "Invalid unit provided";

    let standardValue;

    if (from === "fahrenheit") {
      standardValue = (value - 32) / 1.8;
    } else if (from == "kelvin") {
      standardValue = value - 273.15;
    } else {
      standardValue = value / ALL_UNITS[from].value;
    }

    if (to === "fahrenheit") {
      return standardValue * 1.8 + 32;
    } else if (to === "kelvin") {
      return standardValue + 273.15;
    } else {
      return standardValue * ALL_UNITS[to].value;
    }
  }

  export function convertWithPreset(value: number, preset: UnitConversionPreset) {
    if (preset.type === null && preset.factor === 1) {
      return value;
    } else if (preset.from === undefined || preset.to === undefined) {
      return value * preset.factor;
    } else {
      return convert(value, preset.from, preset.to) * preset.factor;
    }
  }

  /** Returns the unit key for a differentiated or integrated unit type. */
  export function getFilteredUnitKey(unitKey: string, filter: LineGraphFilter): string {
    switch (filter) {
      case LineGraphFilter.Differentiate:
        if (unitKey.endsWith("PerSecondSquared")) {
          return unitKey.slice(0, -"PerSecondSquared".length) + "PerSecondCubed";
        } else if (unitKey.endsWith("PerSecond")) {
          return unitKey + "Squared";
        } else {
          return unitKey + "PerSecond";
        }
      case LineGraphFilter.Integrate:
        if (unitKey.endsWith("PerSecondCubed")) {
          return unitKey.slice(0, -"PerSecondCubed".length) + "PerSecondSquared";
        } else if (unitKey.endsWith("PerSecondSquared")) {
          return unitKey.slice(0, -"Squared".length);
        } else if (unitKey.endsWith("PerSecond")) {
          return unitKey.slice(0, -"PerSecond".length);
        } else {
          return unitKey + "Seconds";
        }
      default:
        return unitKey;
    }
  }

  export type UIUnitOptions = {
    autoTarget: string | null;
    preset: Units.UnitConversionPreset | null;
  };

  export type UnitConversionPreset = {
    type: string | null;
    from?: string;
    to?: string;
    factor: number;
  };

  export const NoopUnitConversion: UnitConversionPreset = {
    type: null,
    factor: 1
  };

  export const MAX_RECENT_UNITS = 5;

  export const GROUP_BY_UNIT: { [id: string]: string } = (() => {
    let output: { [id: string]: string } = {};
    Object.entries(UNIT_GROUPS).forEach(([group, units]) => {
      Object.keys(units).forEach((unit) => {
        output[unit] = group;
      });
    });
    return output;
  })();

  export const UNIT_SUFFIXES: { [key: string]: string } = (() => {
    let suffixes: { [key: string]: string } = {};
    Object.entries(ALL_UNITS).forEach(([key, config]) => {
      config.names.forEach((name) => {
        if (name.length === 0) return;
        suffixes[name] = key;
        suffixes[" " + name] = key;
        suffixes["_" + name] = key;
        if (name.includes(" ")) {
          suffixes[name.replaceAll(" ", "")] = key;
          suffixes[name.replaceAll(" ", "_")] = key;
        }
        if (name.includes(" per ")) {
          suffixes[name.replaceAll(" per ", "/")] = key;
          suffixes[name.replaceAll(" per ", "/").replaceAll(" ", "")] = key;
          suffixes[name.replaceAll(" per ", "/").replaceAll(" ", "_")] = key;
        }
      });
    });
    return suffixes;
  })();

  export function getUnitForField(fieldKey: string): string | null {
    let fieldKeyLowercase = fieldKey.toLowerCase();
    let matchedSuffixes = Object.keys(UNIT_SUFFIXES).filter(
      (suffix) =>
        !suffix.includes("/") &&
        fieldKey.length > suffix.length &&
        fieldKeyLowercase.endsWith(suffix.toLowerCase()) &&
        !fieldKeyLowercase.endsWith("/" + suffix.toLowerCase()) &&
        (suffix.startsWith("_") || suffix.startsWith(" ") || charIsCapital(fieldKey, fieldKey.length - suffix.length))
    );
    if (matchedSuffixes.length === 0) return null;

    let maxSuffixLength = matchedSuffixes.reduce((max, suffix) => Math.max(max, suffix.length), 0);
    let longestSuffixes = matchedSuffixes.filter((suffix) => suffix.length === maxSuffixLength);
    if (longestSuffixes.length === 1) return UNIT_SUFFIXES[longestSuffixes[0]];

    let bestSuffix = longestSuffixes[0];
    let bestMatchedChars = 0;
    for (let i = 0; i < longestSuffixes.length; i++) {
      let matchedChars = 0;
      for (let j = 0; j < longestSuffixes[i].length; j++) {
        if (fieldKey[fieldKey.length - longestSuffixes[i].length + j] === longestSuffixes[i][j]) {
          matchedChars++;
        }
      }
      if (matchedChars > bestMatchedChars) {
        bestSuffix = longestSuffixes[i];
        bestMatchedChars = matchedChars;
      }
    }
    return UNIT_SUFFIXES[bestSuffix];
  }
}

// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

/**
 * Special case for running commands. Commands have a start time, end time, and data that doesn't change over time.
 * This is used to optimize storage and data lookup for controllers and renderers.
 */
export interface V3LogCommand {
  /**
   * Name of the command.
   */
  name: string;

  /**
   * Unique run ID for the command.
   */
  id: number;

  /**
   * Run ID of the parent command. Undefined if there is no parent (i.e., the command is a root).
   */
  parentId?: number;

  requirements: string[];

  /**
   * Start and end time of the command.
   */
  range: [number, number];

  /**
   * Any children of this command.
   */
  children: V3LogCommand[];

  /**
   * Depth of the command in the command tree. 0 for roots and positive for children.
   */
  depth: number;

  /**
   * Is this command a default command for a mechanism?
   */
  isDefaultCommand?: boolean;

  // last_time_ms and total_time_ms change over time, so they are stored as per-snapshot slot fields
  // (slots/<n>/lastTimeMs and slots/<n>/totalTimeMs) rather than on this interval object
}

/**
 * 1-to-1 mapping to the v3 mechanism protobuf.
 */
export type V3MechanismProto = {
  name: string;
};

/**
 * 1-to-1 mapping to the v3 command protobuf.
 */
export type V3CommandProto = {
  name: string;
  id: number;
  parentId?: number;
  requirements: V3MechanismProto[];
  lastTimeMs: number;
  totalTimeMs: number;
  isDefaultCommand?: boolean;
};

/**
 * 1-to-1 mapping to the v3 scheduler protobuf.
 */
export type V3SchedulerProto = {
  runningCommands: V3CommandProto[];
  queuedCommands: V3CommandProto[];
  lastTimeMs?: number;
};

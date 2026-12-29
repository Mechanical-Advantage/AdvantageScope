// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { upperBound } from "../util";
import Log from "./Log";
import { V3CommandProto, V3LogCommand, V3SchedulerProto } from "./LogCommandState";
import LogField from "./LogField";
import ProtoDecoder from "./ProtoDecoder";

/**
 * In-memory active parser state for a single scheduler, tracking live commands
 * and slot occupancy.
 */
export interface SchedulerActiveState {
  slotCount: number;
  lastObservationTimestamp: number;
  activeCommands: Map<number, { slot: number; depth: number }>;
  activeSlots: Map<number, number>; // slot index -> command id
  freeSlots: Set<number>;
}

/**
 * Returns the latest value from a field, or `undefined` if empty.
 */
function getLatestValue<T>(field: LogField | null | undefined): T | undefined {
  if (!field) return undefined;
  const serialized = field.toSerialized();
  if (serialized.values.length > 0) {
    return serialized.values[serialized.values.length - 1] as T;
  }
  return undefined;
}

/**
 * Returns the latest timestamp from a field, or `-Infinity` if empty.
 */
function getLatestTimestamp(field: LogField | null | undefined): number {
  if (!field) return -Infinity;
  const timestamps = field.getTimestamps();
  return timestamps.length > 0 ? timestamps[timestamps.length - 1] : -Infinity;
}

/**
 * Returns the value of a field at or immediately before `timestamp`, or `fallback` if unavailable.
 */
function getValueAt<T>(field: LogField | null | undefined, timestamp: number, fallback: T): T {
  if (!field) return fallback;
  const serialized = field.toSerialized();
  const idx = upperBound(serialized.timestamps, timestamp) - 1;
  return idx >= 0 ? (serialized.values[idx] as T) : fallback;
}

/**
 * Manages normalization of WPILib Commands v3 protobuf snapshots into standard log fields,
 * and reconstructs `V3LogCommand[]` intervals for visualization.
 *
 * ### Architecture and Field Contract
 *
 * Commands v3 history is normalized into ordinary typed log fields under the scheduler root:
 * - `runningCount` (Number): Number of currently running commands.
 * - `lastTimeMs` (Number): Scheduler run time in milliseconds, updated on every snapshot.
 * - `slots/<n>/active` (Boolean): Whether the slot currently holds a running command.
 * - `slots/<n>/id` (Number): Unique command run ID while active, or `-1` when idle.
 * - `slots/<n>/name` (String): Command name.
 * - `slots/<n>/parentId` (Number): Parent command run ID, or `-1` for root commands.
 * - `slots/<n>/requirements` (StringArray): Names of required mechanisms.
 * - `slots/<n>/depth` (Number): Depth in the command hierarchy (`0` for roots).
 * - `slots/<n>/isDefaultCommand` (Boolean): Whether the command is a default command.
 * - `slots/<n>/lastTimeMs` (Number): Time of the command's most recent run in milliseconds, updated on every snapshot while active.
 * - `slots/<n>/totalTimeMs` (Number): Total accumulated run time of the command in milliseconds, updated on every snapshot while active.
 *
 * ### Performance Characteristics
 *
 * - **Field Count:** `O(C)` where `C` is peak concurrent commands (reusable slots).
 * - **Query Latency:** `O(C * log(R) + K * log(R))` for a window `[start, end]`, where `R` is retained
 *   runs per slot and `K` is the number of active command instances overlapping the window.
 * - **Memory Bounds:** Linear in raw protobuf history and command state transitions; unchanged values
 *   are deduplicated automatically by `LogField`.
 */
export class CommandsV3Normalizer {
  private schedulers = new Map<string, SchedulerActiveState>();

  /**
   * Clears in-memory parser state for a scheduler key (or all schedulers if `key` is omitted).
   */
  reset(key?: string) {
    if (key !== undefined) {
      this.schedulers.delete(key);
    } else {
      this.schedulers.clear();
    }
  }

  /**
   * Retrieves or initializes the active scheduler parser state.
   */
  private getState(log: Log, key: string): SchedulerActiveState {
    let state = this.schedulers.get(key);
    if (!state) {
      state = this.initStateFromLog(log, key);
      this.schedulers.set(key, state);
    }
    return state;
  }

  /**
   * Re-initializes active state from the latest standard slot fields in the log.
   * Enables continuous ingestion when resuming after serialization or worker transfer.
   */
  initStateFromLog(log: Log, key: string): SchedulerActiveState {
    let lastObservationTimestamp = Math.max(
      getLatestTimestamp(log.getField(key)),
      getLatestTimestamp(log.getField(`${key}/runningCount`))
    );

    const activeCommands = new Map<number, { slot: number; depth: number }>();
    const activeSlots = new Map<number, number>();
    const freeSlots = new Set<number>();

    let slotCount = 0;
    for (let s = 0; ; s++) {
      const idField = log.getField(`${key}/slots/${s}/id`);
      if (!idField) break;
      slotCount = s + 1;

      lastObservationTimestamp = Math.max(lastObservationTimestamp, getLatestTimestamp(idField));
      const latestId = getLatestValue<number>(idField);
      if (latestId !== undefined && latestId >= 0) {
        const depth = getLatestValue<number>(log.getField(`${key}/slots/${s}/depth`)) ?? 0;
        activeCommands.set(latestId, { slot: s, depth });
        activeSlots.set(s, latestId);
      } else {
        freeSlots.add(s);
      }
    }

    return {
      slotCount,
      lastObservationTimestamp,
      activeCommands,
      activeSlots,
      freeSlots
    };
  }

  /**
   * Processes a decoded scheduler snapshot message and records normalized slot transitions.
   *
   * @param log Log instance to write standard fields into.
   * @param key Scheduler root field key (e.g. `/Telemetry/Robot/Scheduler`).
   * @param timestamp Snapshot timestamp in seconds.
   * @param proto Decoded ProtobufScheduler payload.
   * @param protoDecoder ProtoDecoder used if an out-of-order rebuild is required.
   * @param rebuilding True if currently executing a deterministic rebuild.
   */
  processSnapshot(
    log: Log,
    key: string,
    timestamp: number,
    proto: V3SchedulerProto,
    protoDecoder: ProtoDecoder,
    rebuilding = false
  ) {
    const state = this.getState(log, key);

    // Rebuild if an out-of-order or replacement snapshot arrives during live streaming
    if (!rebuilding && timestamp <= state.lastObservationTimestamp) {
      this.rebuildSchedulerSubtree(log, key, protoDecoder);
      return;
    }

    state.lastObservationTimestamp = timestamp;

    const running = proto.runningCommands ?? [];
    const currentMap = new Map<number, V3CommandProto>();
    running.forEach((cmd) => currentMap.set(cmd.id, cmd));

    // 1. Release the slots for any commands that stopped running
    const stoppedIds: number[] = [];
    state.activeCommands.forEach((_, id) => {
      if (!currentMap.has(id)) {
        stoppedIds.push(id);
      }
    });

    stoppedIds.forEach((id) => {
      const active = state.activeCommands.get(id)!;
      const slot = active.slot;
      log.putBoolean(`${key}/slots/${slot}/active`, timestamp, false);
      log.putNumber(`${key}/slots/${slot}/id`, timestamp, -1);
      state.activeCommands.delete(id);
      state.activeSlots.delete(slot);
      state.freeSlots.add(slot);
    });

    // 2. Identify any newly started commands
    const newCommands: V3CommandProto[] = [];
    running.forEach((cmd) => {
      if (!state.activeCommands.has(cmd.id)) {
        newCommands.push(cmd);
      }
    });

    if (newCommands.length > 0) {
      const activeDepths = new Map<number, number>();
      state.activeCommands.forEach((active, id) => activeDepths.set(id, active.depth));

      const computeDepth = (cmd: V3CommandProto, visited = new Set<number>()): number => {
        if (visited.has(cmd.id)) return 0;
        visited.add(cmd.id);
        if (cmd.parentId === undefined) return 0;
        if (activeDepths.has(cmd.parentId)) {
          return activeDepths.get(cmd.parentId)! + 1;
        }
        const parentInSnapshot = currentMap.get(cmd.parentId);
        if (parentInSnapshot) {
          return computeDepth(parentInSnapshot, visited) + 1;
        }
        return 0;
      };

      // 3. Allocate slots and write typed subfields for new commands
      newCommands.forEach((cmd) => {
        const depth = computeDepth(cmd);
        activeDepths.set(cmd.id, depth);

        let slot: number;
        if (state.freeSlots.size > 0) {
          // Reuse the lowest available free slot
          slot = Math.min(...state.freeSlots);
          state.freeSlots.delete(slot);
        } else {
          // Expand the slot pool
          slot = state.slotCount++;
        }

        const slotPrefix = `${key}/slots/${slot}`;
        log.putBoolean(`${slotPrefix}/active`, timestamp, true);
        log.putNumber(`${slotPrefix}/id`, timestamp, cmd.id);
        log.putString(`${slotPrefix}/name`, timestamp, cmd.name);
        log.putNumber(`${slotPrefix}/parentId`, timestamp, cmd.parentId ?? -1);
        log.putStringArray(
          `${slotPrefix}/requirements`,
          timestamp,
          cmd.requirements ? cmd.requirements.map((r) => r.name) : []
        );
        log.putNumber(`${slotPrefix}/depth`, timestamp, depth);
        log.putBoolean(`${slotPrefix}/isDefaultCommand`, timestamp, Boolean(cmd.isDefaultCommand));

        state.activeCommands.set(cmd.id, { slot, depth });
        state.activeSlots.set(slot, cmd.id);
      });
    }

    // 4. Record timing for every running command, since these values change on each snapshot
    running.forEach((cmd) => {
      const active = state.activeCommands.get(cmd.id);
      if (active === undefined) return;
      const slotPrefix = `${key}/slots/${active.slot}`;
      log.putNumber(`${slotPrefix}/lastTimeMs`, timestamp, cmd.lastTimeMs ?? 0);
      log.putNumber(`${slotPrefix}/totalTimeMs`, timestamp, cmd.totalTimeMs ?? 0);
    });

    // 5. Record the scheduler's own run time, since it changes on each snapshot
    log.putNumber(`${key}/lastTimeMs`, timestamp, proto.lastTimeMs ?? 0);

    // 6. Record the current running command count (deduplicated automatically by LogField)
    log.putNumber(`${key}/runningCount`, timestamp, state.activeCommands.size);
  }

  /**
   * Rebuilds the generated scheduler subtree deterministically from stored raw protobuf bytes.
   * Invoked when late-arriving or replacement records are inserted out of order.
   */
  private rebuildSchedulerSubtree(log: Log, key: string, protoDecoder: ProtoDecoder) {
    // Delete any existing generated subtree fields
    const runningCountKey = `${key}/runningCount`;
    const lastTimeKey = `${key}/lastTimeMs`;
    const slotsPrefix = `${key}/slots/`;
    const keysToDelete = log
      .getFieldKeys()
      .filter((k) => k === runningCountKey || k === lastTimeKey || k.startsWith(slotsPrefix));
    keysToDelete.forEach((k) => log.deleteField(k));

    this.reset(key);

    const rawData = log.getRaw(key, -Infinity, Infinity);
    if (!rawData || rawData.timestamps.length === 0) return;

    for (let i = 0; i < rawData.timestamps.length; i++) {
      const t = rawData.timestamps[i];
      const bytes = rawData.values[i];
      try {
        const decoded = protoDecoder.decode("wpi.proto.ProtobufScheduler", bytes);
        if (decoded && decoded.data) {
          this.processSnapshot(log, key, t, decoded.data as V3SchedulerProto, protoDecoder, true);
        }
      } catch {}
    }
  }

  /**
   * Retention safeguard: when log data before a cutoff timestamp is purged (`clearBeforeTime`),
   * ensure active slots for any scheduler inactive prior to the cutoff are cleanly terminated
   * at their last known observation timestamp.
   */
  handleClearBeforeTime(log: Log, timestamp: number) {
    this.schedulers.forEach((state, key) => {
      if (state.lastObservationTimestamp < timestamp && state.activeCommands.size > 0) {
        state.activeCommands.forEach((active) => {
          log.putBoolean(`${key}/slots/${active.slot}/active`, state.lastObservationTimestamp, false);
          log.putNumber(`${key}/slots/${active.slot}/id`, state.lastObservationTimestamp, -1);
        });
        log.putNumber(`${key}/runningCount`, state.lastObservationTimestamp, 0);
        state.activeCommands.clear();
        state.activeSlots.clear();
        state.freeSlots.clear();
        for (let s = 0; s < state.slotCount; s++) {
          state.freeSlots.add(s);
        }
      }
    });
  }

  /**
   * Reconstructs `V3LogCommand[]` records overlapping the query window `[start, end]`.
   *
   * This probes sequential slot fields, uses binary search on each slot's `id` timeline to identify
   * candidate runs, computes exact execution intervals, and links parent-child relationships while
   * preserving object identity and guarding against cyclical references.
   *
   * @param log Log instance containing standard fields.
   * @param schedulerKey Scheduler root key (e.g. `/Telemetry/Robot/Scheduler`).
   * @param start Window start time in seconds.
   * @param end Window end time in seconds.
   * @returns Array of reconstructed commands with connected `children` hierarchies.
   */
  getCommands(log: Log, schedulerKey: string, start: number, end: number): V3LogCommand[] {
    const latestTime = log.getTimestampRange()[1];

    // When querying past the latest log timestamp (e.g. during live streaming),
    // clamp the query start so active open-ended commands remain visible.
    const effectiveStart = start > latestTime && start <= end ? latestTime : start;

    const commands: V3LogCommand[] = [];

    for (let s = 0; ; s++) {
      const slotPrefix = `${schedulerKey}/slots/${s}`;
      const idField = log.getField(`${slotPrefix}/id`);
      if (!idField) break;

      const serialized = idField.toSerialized();
      const timestamps: number[] = serialized.timestamps;
      const ids: number[] = serialized.values;
      const n = timestamps.length;
      if (n === 0) continue;

      const nameField = log.getField(`${slotPrefix}/name`);
      const parentIdField = log.getField(`${slotPrefix}/parentId`);
      const requirementsField = log.getField(`${slotPrefix}/requirements`);
      const depthField = log.getField(`${slotPrefix}/depth`);
      const isDefaultField = log.getField(`${slotPrefix}/isDefaultCommand`);

      // Locate the candidate start index
      const lastLessOrEqual = upperBound(timestamps, effectiveStart) - 1;
      const startIndex = lastLessOrEqual === -1 ? 0 : Math.max(0, lastLessOrEqual - 1);

      for (let i = startIndex; i < n; i++) {
        const cmdStart = timestamps[i];
        if (cmdStart > end) {
          break;
        }

        const id = ids[i];
        if (id < 0) continue;

        const cmdEnd = i + 1 < n ? timestamps[i + 1] : Math.max(cmdStart, latestTime);
        if (cmdEnd >= effectiveStart && cmdStart <= end) {
          const rawParentId = getValueAt<number>(parentIdField, cmdStart, -1);
          const isDefaultCommand = getValueAt<boolean>(isDefaultField, cmdStart, false);
          commands.push({
            id,
            parentId: rawParentId >= 0 ? rawParentId : undefined,
            name: getValueAt<string>(nameField, cmdStart, ""),
            requirements: [...getValueAt<string[]>(requirementsField, cmdStart, [])],
            range: [cmdStart, cmdEnd],
            children: [],
            depth: getValueAt<number>(depthField, cmdStart, 0),
            isDefaultCommand: isDefaultCommand || undefined
          });
        }
      }
    }

    // Create parent-child links, preserving shared object instances
    const cmdMap = new Map<number, V3LogCommand>();
    commands.forEach((c) => cmdMap.set(c.id, c));

    commands.forEach((c) => {
      if (c.parentId !== undefined) {
        const parent = cmdMap.get(c.parentId);
        if (parent && parent !== c) {
          parent.children.push(c);
        }
      }
    });

    return commands;
  }
}

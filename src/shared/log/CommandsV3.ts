// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import Log from "./Log";
import { V3CommandProto, V3LogCommand, V3SchedulerProto } from "./LogCommandState";
import LogField from "./LogField";

export const COMMANDS_V3_SUBTREE = ".commandsV3";

/**
 * Compact JSON descriptor stored in a slot field when a command run starts.
 * Contains static command metadata without embedded timestamps or nested child objects.
 */
export interface CommandV3Descriptor {
  id: number;
  name: string;
  parentId?: number;
  requirements: string[];
  depth: number;
  isDefaultCommand?: boolean;
}

/**
 * In-memory active parser state for a single scheduler, tracking live commands,
 * slot occupancy, and observation counter.
 */
export interface SchedulerActiveState {
  slotCount: number;
  observationCount: number;
  lastObservationTimestamp: number;
  activeCommands: Map<number, { slot: number; descriptor: CommandV3Descriptor; depth: number }>;
  activeSlots: Map<number, number>; // slot index -> command id
  freeSlots: Set<number>;
}

/**
 * Binary search for the largest index in a sorted array where `array[index]` <= `target`.
 * Returns -1 if `target` is smaller than array[0].
 */
function findLastLessOrEqual(array: number[], target: number): number {
  let low = 0;
  let high = array.length - 1;
  let result = -1;
  while (low <= high) {
    const mid = (low + high) / 2;
    if (array[mid] <= target) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return result;
}

/**
 * Helper to get the last recorded value from a numeric log field.
 */
function getLatestNumericValue(field: LogField | null | undefined): number | undefined {
  if (!field) return undefined;
  const serialized = field.toSerialized();
  if (serialized.values.length > 0) {
    return serialized.values[serialized.values.length - 1];
  }
  return undefined;
}

/**
 * Manages normalization of WPILib Commands v3 protobuf snapshots into standard log fields,
 * and reconstructs `V3LogCommand[]` intervals for visualization.
 *
 * ### Architecture and Field Contract
 *
 * Commands v3 history is normalized into ordinary log fields under the scheduler root:
 * - `.commandsV3/slotCount` (Number): The peak number of reusable concurrency slots allocated.
 * - `.commandsV3/observations` (Number): A monotonically increasing observation counter recorded
 *   at each decoded scheduler timestamp, providing exact terminal boundaries.
 * - `.commandsV3/slots/<n>` (String): A reusable slot string field holding a JSON descriptor
 *   when active, and an empty string (`""`) when inactive.
 *
 * ### Performance Characteristics
 *
 * - **Field Count:** `O(C)` where `C` is peak concurrent commands (reusable slots).
 * - **Query Latency:** `O(C*log(R) + K)` for a window `[start, end]`, where `R` is retained runs
 *   per slot and `K` is the number of active command instances overlapping the window.
 * - **Memory Bounds:** Linear in raw protobuf history and command state transitions; no redundant
 *   timing sample expansion or duplicate object graphs.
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
   * Re-initializes active state from the latest standard slot and observation fields in the log.
   * Enables continuous ingestion when resuming after serialization or worker transfer.
   */
  initStateFromLog(log: Log, key: string): SchedulerActiveState {
    const obsField = log.getField(`${key}/${COMMANDS_V3_SUBTREE}/observations`);
    const slotCountField = log.getField(`${key}/${COMMANDS_V3_SUBTREE}/slotCount`);

    const observationCount = getLatestNumericValue(obsField) ?? 0;
    const lastObservationTimestamp = obsField?.getTimestamps().slice(-1)[0] ?? -Infinity;
    const slotCount = getLatestNumericValue(slotCountField) ?? 0;

    const activeCommands = new Map<number, { slot: number; descriptor: CommandV3Descriptor; depth: number }>();
    const activeSlots = new Map<number, number>();
    const freeSlots = new Set<number>();

    for (let s = 0; s < slotCount; s++) {
      const slotField = log.getField(`${key}/${COMMANDS_V3_SUBTREE}/slots/${s}`);
      const serialized = slotField?.toSerialized();
      let occupied = false;

      if (serialized && serialized.values.length > 0) {
        const rawDesc = serialized.values[serialized.values.length - 1];
        if (rawDesc && rawDesc.length > 0) {
          try {
            const desc = JSON.parse(rawDesc) as CommandV3Descriptor;
            activeCommands.set(desc.id, { slot: s, descriptor: desc, depth: desc.depth });
            activeSlots.set(s, desc.id);
            occupied = true;
          } catch {}
        }
      }

      if (!occupied) {
        freeSlots.add(s);
      }
    }

    return {
      slotCount,
      observationCount,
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
   * @param rebuilding True if currently executing a deterministic rebuild.
   */
  processSnapshot(log: Log, key: string, timestamp: number, proto: V3SchedulerProto, rebuilding = false) {
    const state = this.getState(log, key);

    // Rebuild if an out-of-order or replacement snapshot arrives during live streaming
    if (!rebuilding && timestamp <= state.lastObservationTimestamp) {
      this.rebuildSchedulerSubtree(log, key, timestamp);
      return;
    }

    // Initialize the slot count field on first observation
    if (state.observationCount === 0) {
      log.putNumber(`${key}/${COMMANDS_V3_SUBTREE}/slotCount`, timestamp, state.slotCount);
    }

    // Record observation counter tick (preserves terminal boundary on repeated identical snapshots)
    state.observationCount++;
    state.lastObservationTimestamp = timestamp;
    log.putNumber(`${key}/${COMMANDS_V3_SUBTREE}/observations`, timestamp, state.observationCount);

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
      log.putString(`${key}/${COMMANDS_V3_SUBTREE}/slots/${slot}`, timestamp, "");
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

    if (newCommands.length === 0) {
      return;
    }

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

    // 3. Allocate slots and write JSON descriptors for new commands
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
        log.putNumber(`${key}/${COMMANDS_V3_SUBTREE}/slotCount`, timestamp, state.slotCount);
      }

      const descriptor: CommandV3Descriptor = {
        id: cmd.id,
        name: cmd.name,
        requirements: cmd.requirements ? cmd.requirements.map((r) => r.name) : [],
        depth
      };
      if (cmd.parentId !== undefined) {
        descriptor.parentId = cmd.parentId;
      }
      if (cmd.isDefaultCommand) {
        descriptor.isDefaultCommand = true;
      }

      log.putString(`${key}/${COMMANDS_V3_SUBTREE}/slots/${slot}`, timestamp, JSON.stringify(descriptor));
      state.activeCommands.set(cmd.id, { slot, descriptor, depth });
      state.activeSlots.set(slot, cmd.id);
    });
  }

  /**
   * Rebuilds the generated `.commandsV3` subtree deterministically from stored raw protobuf bytes.
   * Invoked when late-arriving or replacement records are inserted out of order.
   */
  private rebuildSchedulerSubtree(log: Log, key: string, triggerTimestamp?: number) {
    const existingState = this.schedulers.get(key);
    let maxObsTime = existingState ? existingState.lastObservationTimestamp : -Infinity;
    if (triggerTimestamp !== undefined && triggerTimestamp > maxObsTime) {
      maxObsTime = triggerTimestamp;
    }

    // Delete any existing generated subtree fields
    const prefix = `${key}/${COMMANDS_V3_SUBTREE}`;
    const keysToDelete = log.getFieldKeys().filter((k) => k === prefix || k.startsWith(`${prefix}/`));
    keysToDelete.forEach((k) => log.deleteField(k));

    this.reset(key);

    const rawData = log.getRaw(key, -Infinity, Infinity);
    if (!rawData || rawData.timestamps.length === 0) return;

    const protoDecoder = (log as any).protoDecoder;
    if (!protoDecoder) return;

    for (let i = 0; i < rawData.timestamps.length; i++) {
      const t = rawData.timestamps[i];
      const bytes = rawData.values[i];
      try {
        const decoded = protoDecoder.decode("wpi.proto.ProtobufScheduler", bytes);
        if (decoded && decoded.data) {
          this.processSnapshot(log, key, t, decoded.data as V3SchedulerProto, true);
        }
      } catch {}
    }

    const state = this.getState(log, key);
    if (maxObsTime > state.lastObservationTimestamp && Number.isFinite(maxObsTime)) {
      state.observationCount++;
      state.lastObservationTimestamp = maxObsTime;
      log.putNumber(`${key}/${COMMANDS_V3_SUBTREE}/observations`, maxObsTime, state.observationCount);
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
          log.putString(`${key}/${COMMANDS_V3_SUBTREE}/slots/${active.slot}`, state.lastObservationTimestamp, "");
        });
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
   * This scans allocated slot fields using binary search to identify candidate transitions,
   * computes exact execution intervals, and links parent-child relationships while preserving
   * object identity and guarding against cyclical references.
   *
   * @param log Log instance containing standard fields.
   * @param schedulerKey Scheduler root key (e.g. `/Telemetry/Robot/Scheduler`).
   * @param start Window start time in seconds.
   * @param end Window end time in seconds.
   * @returns Array of reconstructed commands with connected `children` hierarchies.
   */
  getCommands(log: Log, schedulerKey: string, start: number, end: number): V3LogCommand[] {
    const obsField = log.getField(`${schedulerKey}/${COMMANDS_V3_SUBTREE}/observations`);
    if (!obsField) return [];

    const obsTimestamps = obsField.getTimestamps();
    if (obsTimestamps.length === 0) return [];
    const latestObsTime = obsTimestamps[obsTimestamps.length - 1];

    // Determine the total slot count
    const slotCountField = log.getField(`${schedulerKey}/${COMMANDS_V3_SUBTREE}/slotCount`);
    let slotCount = getLatestNumericValue(slotCountField) ?? 0;

    // Check for any higher slot fields that exist in the log (e.g. across merged streams)
    const slotPrefix = `${schedulerKey}/${COMMANDS_V3_SUBTREE}/slots/`;
    log.getFieldKeys().forEach((k) => {
      if (k.startsWith(slotPrefix)) {
        const idx = parseInt(k.slice(slotPrefix.length), 10);
        if (!isNaN(idx) && idx + 1 > slotCount) {
          slotCount = idx + 1;
        }
      }
    });

    if (slotCount === 0) return [];

    const commands: V3LogCommand[] = [];

    // When querying past the latest observation timestamp (e.g. during live streaming),
    // clamp the query start to latestObsTime so active open-ended commands remain visible.
    const effectiveStart = start > latestObsTime && start <= end ? latestObsTime : start;

    for (let s = 0; s < slotCount; s++) {
      const slotField = log.getField(`${schedulerKey}/${COMMANDS_V3_SUBTREE}/slots/${s}`);
      if (!slotField) continue;

      const serialized = slotField.toSerialized();
      const timestamps: number[] = serialized.timestamps;
      const values: string[] = serialized.values;
      const n = timestamps.length;
      if (n === 0) continue;

      // Locate the candidate start index
      const lastLessOrEqual = findLastLessOrEqual(timestamps, effectiveStart);
      const startIndex = lastLessOrEqual === -1 ? 0 : Math.max(0, lastLessOrEqual - 1);

      for (let i = startIndex; i < n; i++) {
        const cmdStart = timestamps[i];
        if (cmdStart > end) {
          break;
        }

        const cmdEnd = i + 1 < n ? timestamps[i + 1] : latestObsTime;
        const val = values[i];

        // A non-empty string indicates an active command run descriptor
        if (val && val.length > 0 && cmdEnd >= effectiveStart && cmdStart <= end) {
          try {
            const desc = JSON.parse(val) as CommandV3Descriptor;
            commands.push({
              id: desc.id,
              parentId: desc.parentId,
              name: desc.name,
              requirements: desc.requirements ? [...desc.requirements] : [],
              range: [cmdStart, cmdEnd],
              children: [],
              depth: desc.depth,
              isDefaultCommand: desc.isDefaultCommand
            });
          } catch {}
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

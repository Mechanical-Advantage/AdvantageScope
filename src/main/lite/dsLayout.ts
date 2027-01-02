// Copyright (c) 2021-2027 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { Distribution, DISTRIBUTION } from "../../shared/buildConstants";
import { GraphColors } from "../../shared/Colors";
import { HubState } from "../../shared/HubState";
import TabType from "../../shared/TabType";

export function getDefaultDsLayout(): HubState {
  return {
    sidebar: { width: 300, expanded: ["/Control", "/Status"] },
    tabs: {
      selected: DISTRIBUTION !== Distribution.LiteDS ? 1 : 0,
      tabs: [
        ...(DISTRIBUTION !== Distribution.LiteDS
          ? [
              {
                type: TabType.Documentation,
                title: "",
                controller: null,
                controllerUUID: "0",
                renderer: "",
                controlsHeight: 0
              }
            ]
          : []),
        {
          type: TabType.LineGraph,
          title: t("tabs.overview"),
          controller: {
            leftSources: [
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Power/Battery",
                logType: "Number",
                visible: true,
                options: { color: "#e5b31b", size: "bold" },
                alias: t("dsLayout.batteryVoltage")
              }
            ],
            rightSources: [
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/CPU",
                logType: "Number",
                visible: true,
                options: { color: "#af2437", size: "normal" },
                alias: t("dsLayout.robotCpu")
              }
            ],
            discreteSources: [
              {
                type: "stripes",
                logKey: "DS:/Dscomm/Status/DriverStation/RobotState/state",
                logType: "String",
                visible: true,
                options: { color: "#858584" },
                alias: t("dsLayout.robotState")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Status/Robot/StatusWord/brownout",
                logType: "Boolean",
                visible: true,
                options: { color: "#e5b31b" },
                alias: t("dsLayout.brownout")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Status/Robot/WatchdogNotFed",
                logType: "Boolean",
                visible: true,
                options: { color: "#e48b32" },
                alias: t("dsLayout.watchdogFault")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Control/Robot/ControlData/ControlWord/eStop",
                logType: "Boolean",
                visible: true,
                options: { color: "#af2437" },
                alias: t("dsLayout.eStop")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Control/Robot/ControlData/ControlWord/fmsConnected",
                logType: "Boolean",
                visible: true,
                options: { color: "#3b875a" },
                alias: t("dsLayout.fmsConnected")
              },
              {
                type: "alerts",
                logKey: "DS:/Dscomm/Alerts",
                logType: "Alerts",
                visible: true,
                options: {},
                alias: t("dsLayout.alerts")
              }
            ],
            leftLockedRange: [0, 20],
            rightLockedRange: [0, 100],
            leftUnitConversion: { autoTarget: null, preset: null },
            rightUnitConversion: { autoTarget: null, preset: null },
            leftFilter: 0,
            rightFilter: 0,
            showRobotMode: true
          },
          controllerUUID: "1",
          renderer: null,
          controlsHeight: 235
        },
        {
          type: TabType.Console,
          title: "",
          controller: {
            field: "DS:/Dscomm/Console",
            autoPopulate: false
          },
          controllerUUID: "2",
          renderer: { highlight: true },
          controlsHeight: 0
        },
        {
          type: TabType.LineGraph,
          title: t("tabs.power"),
          controller: {
            leftSources: [
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Power/Battery",
                logType: "Number",
                visible: true,
                options: { color: "#e5b31b", size: "bold" },
                alias: t("dsLayout.batteryVoltage")
              }
            ],
            rightSources: Array.from({ length: 24 }, (_, index) => ({
              type: "stepped",
              logKey: `DS:/Dscomm/Status/Power/ChannelCurrents/${index}`,
              logType: "Number",
              visible: true,
              options: { color: GraphColors[index % GraphColors.length], size: "normal" },
              alias: t("dsLayout.channelCurrent", { index })
            })),
            discreteSources: [
              {
                type: "graph",
                logKey: "DS:/Dscomm/Status/Robot/StatusWord/brownout",
                logType: "Boolean",
                visible: true,
                options: { color: "#af2437" },
                alias: t("dsLayout.brownout")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Status/Power/HighVoltageBattery",
                logType: "Boolean",
                visible: true,
                options: { color: "#e5b31b" },
                alias: t("dsLayout.highVoltageBattery")
              }
            ],
            leftLockedRange: [0, 20],
            rightLockedRange: [0, 80],
            leftUnitConversion: { autoTarget: null, preset: null },
            rightUnitConversion: { autoTarget: null, preset: null },
            leftFilter: 0,
            rightFilter: 0,
            showRobotMode: true
          },
          controllerUUID: "3",
          renderer: null,
          controlsHeight: 255
        },
        {
          type: TabType.LineGraph,
          title: t("tabs.communication"),
          controller: {
            leftSources: [
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Timing/PacketTime",
                logType: "Number",
                visible: true,
                options: { color: "#3b875a", size: "normal" },
                alias: t("dsLayout.tripTime")
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Connection/FmsTimes/tripTimeMs",
                logType: "Number",
                visible: false,
                options: { color: "#e48b32", size: "normal" },
                alias: t("dsLayout.fmsTripTime")
              }
            ],
            rightSources: [
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Timing/LostPackets",
                logType: "Number",
                visible: true,
                options: { color: "#e5b31b", size: "normal" },
                alias: t("dsLayout.lostPackets")
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Connection/FmsTimes/lostPackets",
                logType: "Number",
                visible: false,
                options: { color: "#d993aa", size: "normal" },
                alias: t("dsLayout.fmsLostPackets")
              }
            ],
            discreteSources: [
              {
                type: "stripes",
                logKey: "DS:/Dscomm/Status/Connection/HasTcpConn",
                logType: "Boolean",
                visible: true,
                options: { color: "#2b66a2" },
                alias: t("dsLayout.robotConnected")
              },
              {
                type: "stripes",
                logKey: "DS:/Dscomm/Status/Robot/HasUserCodeReady",
                logType: "Boolean",
                visible: true,
                options: { color: "#e48b32" },
                alias: t("dsLayout.robotCodeReady")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Control/Robot/ControlData/ControlWord/fmsConnected",
                logType: "Boolean",
                visible: true,
                options: { color: "#3b875a" },
                alias: t("dsLayout.fmsConnected")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Status/DriverStation/Ping/Robot",
                logType: "Boolean",
                visible: false,
                options: { color: "#2b66a2" },
                alias: t("dsLayout.pingRobot")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Status/DriverStation/Ping/Radio",
                logType: "Boolean",
                visible: false,
                options: { color: "#c0b487" },
                alias: t("dsLayout.pingRadio")
              },
              {
                type: "graph",
                logKey: "DS:/Dscomm/Status/DriverStation/Ping/Fms",
                logType: "Boolean",
                visible: false,
                options: { color: "#3b875a" },
                alias: t("dsLayout.pingFms")
              }
            ],
            leftLockedRange: null,
            rightLockedRange: null,
            leftUnitConversion: { autoTarget: "milliseconds", preset: null },
            rightUnitConversion: { autoTarget: null, preset: null },
            leftFilter: 0,
            rightFilter: 0,
            showRobotMode: true
          },
          controllerUUID: "4",
          renderer: null,
          controlsHeight: 235
        },
        {
          type: TabType.LineGraph,
          title: t("tabs.system"),
          controller: {
            leftSources: [
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/CPU",
                logType: "Number",
                visible: true,
                options: { color: "#af2437", size: "bold" },
                alias: t("dsLayout.robotCpu")
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/DriverStation/DsCpuUtilization",
                logType: "Number",
                visible: true,
                options: { color: "#80588e", size: "normal" },
                alias: t("dsLayout.dsCpu")
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/DriverStation/DsMemoryUtilization",
                logType: "Number",
                visible: true,
                options: { color: "#2b66a2", size: "normal" },
                alias: t("dsLayout.dsMemory")
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/DriverStation/DsBattery",
                logType: "Number",
                visible: false,
                options: { color: "#3b875a", size: "normal" },
                alias: t("dsLayout.dsBattery")
              }
            ],
            rightSources: [
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/FreeMemory",
                logType: "Number",
                visible: true,
                options: { color: "#e48b32", size: "normal" },
                alias: t("dsLayout.robotFreeMemory")
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/FreeStorage",
                logType: "Number",
                visible: false,
                options: { color: "#c0b487", size: "normal" },
                alias: t("dsLayout.robotFreeStorage")
              }
            ],
            discreteSources: [],
            leftLockedRange: [0, 100],
            rightLockedRange: null,
            leftUnitConversion: { autoTarget: null, preset: null },
            rightUnitConversion: { autoTarget: "gigabytes", preset: null },
            leftFilter: 0,
            rightFilter: 0,
            showRobotMode: true
          },
          controllerUUID: "5",
          renderer: null,
          controlsHeight: 235
        },
        {
          type: TabType.LineGraph,
          title: t("tabs.can"),
          controller: {
            leftSources: [
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/0",
                logType: "Number",
                visible: true,
                options: { color: "#2b66a2", size: "normal" },
                alias: t("dsLayout.canBus", { index: 0 })
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/1",
                logType: "Number",
                visible: true,
                options: { color: "#e5b31b", size: "normal" },
                alias: t("dsLayout.canBus", { index: 1 })
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/2",
                logType: "Number",
                visible: true,
                options: { color: "#af2437", size: "normal" },
                alias: t("dsLayout.canBus", { index: 2 })
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/3",
                logType: "Number",
                visible: true,
                options: { color: "#80588e", size: "normal" },
                alias: t("dsLayout.canBus", { index: 3 })
              },
              {
                type: "stepped",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/4",
                logType: "Number",
                visible: true,
                options: { color: "#3b875a", size: "normal" },
                alias: t("dsLayout.canBus", { index: 4 })
              }
            ],
            rightSources: [],
            discreteSources: [],
            leftLockedRange: [0, 100],
            rightLockedRange: null,
            leftUnitConversion: { autoTarget: null, preset: null },
            rightUnitConversion: { autoTarget: null, preset: null },
            leftFilter: 0,
            rightFilter: 0,
            showRobotMode: true
          },
          controllerUUID: "6",
          renderer: null,
          controlsHeight: 305
        },
        {
          type: TabType.Joysticks,
          title: "",
          controller: ["Generic Joystick", "Generic Joystick", "None", "None", "None", "None"],
          controllerUUID: "7",
          renderer: null,
          controlsHeight: 85
        },
        {
          type: TabType.Statistics,
          title: t("tabs.batteryStats"),
          controller: {
            sources: [
              {
                type: "independent",
                logKey: "DS:/Dscomm/Status/Power/Battery",
                logType: "Number",
                visible: true,
                options: { color: "#e5b31b" },
                alias: t("dsLayout.batteryVoltage")
              }
            ],
            timeRange: "enabled",
            rangeMin: 0,
            rangeMax: 20,
            stepSize: 0.5
          },
          controllerUUID: "8",
          renderer: null,
          controlsHeight: 160
        },
        {
          type: TabType.Statistics,
          title: t("tabs.utilizationStats"),
          controller: {
            sources: [
              {
                type: "independent",
                logKey: "DS:/Dscomm/Status/Resources/CPU",
                logType: "Number",
                visible: true,
                options: { color: "#af2437" },
                alias: t("dsLayout.robotCpu")
              },
              {
                type: "independent",
                logKey: "DS:/Dscomm/Status/DriverStation/DsCpuUtilization",
                logType: "Number",
                visible: true,
                options: { color: "#80588e" },
                alias: t("dsLayout.dsCpu")
              },
              {
                type: "independent",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/0",
                logType: "Number",
                visible: false,
                options: { color: "#2b66a2" },
                alias: t("dsLayout.canBus", { index: 0 })
              },
              {
                type: "independent",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/1",
                logType: "Number",
                visible: false,
                options: { color: "#e5b31b" },
                alias: t("dsLayout.canBus", { index: 1 })
              },
              {
                type: "independent",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/2",
                logType: "Number",
                visible: false,
                options: { color: "#e48b32" },
                alias: t("dsLayout.canBus", { index: 2 })
              },
              {
                type: "independent",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/3",
                logType: "Number",
                visible: false,
                options: { color: "#858584" },
                alias: t("dsLayout.canBus", { index: 3 })
              },
              {
                type: "independent",
                logKey: "DS:/Dscomm/Status/Resources/CanBusUtilizations/4",
                logType: "Number",
                visible: false,
                options: { color: "#3b875a" },
                alias: t("dsLayout.canBus", { index: 4 })
              }
            ],
            timeRange: "enabled",
            rangeMin: 0,
            rangeMax: 100,
            stepSize: 5
          },
          controllerUUID: "9",
          renderer: null,
          controlsHeight: 265
        }
      ]
    }
  };
}

export default getDefaultDsLayout;

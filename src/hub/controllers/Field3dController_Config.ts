// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { NeonColors, NeonColors_RedStart } from "../../shared/Colors";
import { SourceListConfig } from "../../shared/SourceListConfig";
import { SwerveArrangementValues } from "./SwerveController_Config";

const Field3dController_Config: SourceListConfig = {
  title: "hub.field.poses",
  autoAdvance: true,
  allowChildrenFromDrag: false,
  typeMemoryId: "field3d",
  types: [
    {
      key: "robot",
      symbol: "nearme",
      showInTypeName: false,
      color: "#000000",
      darkColor: "#ffffff",
      sourceTypes: [
        "Pose2d",
        "Pose3d",
        "Pose2d[]",
        "Pose3d[]",
        "Transform2d",
        "Transform3d",
        "Transform2d[]",
        "Transform3d[]"
      ],
      showDocs: true,
      options: [
        {
          key: "model",
          showInTypeName: true,
          values: []
        }
      ],
      initialSelectionOption: "model",
      parentKey: "robot",
      previewType: "Pose3d"
    },
    {
      key: "ghost",
      symbol: "nearmeoutline",
      showInTypeName: true,
      color: "color",
      sourceTypes: [
        "Pose2d",
        "Pose3d",
        "Pose2d[]",
        "Pose3d[]",
        "Transform2d",
        "Transform3d",
        "Transform2d[]",
        "Transform3d[]"
      ],
      showDocs: true,
      options: [
        {
          key: "model",
          showInTypeName: true,
          values: []
        },
        {
          key: "color",
          showInTypeName: false,
          values: NeonColors
        },
        {
          key: "fadeOut",
          showInTypeName: false,
          values: ["off", "on"]
        }
      ],
      initialSelectionOption: "model",
      parentKey: "robot",
      previewType: "Pose3d"
    },
    {
      key: "component",
      symbol: "extension",
      showInTypeName: true,
      color: "#9370db",
      sourceTypes: ["Pose3d", "Pose3d[]", "Transform3d", "Transform3d[]"],
      showDocs: true,
      options: [],
      childOf: "robot",
      previewType: "Pose3d"
    },
    {
      key: "mechanism",
      symbol: "settings",
      showInTypeName: true,
      color: "#888888",
      sourceTypes: ["Mechanism2d"],
      showDocs: true,
      options: [
        {
          key: "plane",
          showInTypeName: false,
          values: ["xz", "yz"]
        }
      ],
      childOf: "robot"
    },
    {
      key: "vision",
      symbol: "target",
      showInTypeName: true,
      color: "color",
      sourceTypes: [
        "Pose2d",
        "Pose3d",
        "Pose2d[]",
        "Pose3d[]",
        "Transform2d",
        "Transform3d",
        "Transform2d[]",
        "Transform3d[]",
        "Translation2d",
        "Translation3d",
        "Translation2d[]",
        "Translation3d[]"
      ],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: NeonColors
        },
        {
          key: "size",
          showInTypeName: false,
          values: ["normal", "bold"]
        }
      ],
      childOf: ["robot", "camera"],
      previewType: "Translation3d"
    },
    {
      key: "swerveModuleVelocities",
      symbol: "zoomoutmap",
      showInTypeName: true,
      color: "color",
      sourceTypes: ["SwerveModuleVelocity[]", "SwerveModuleState[]"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: NeonColors_RedStart
        },
        {
          key: "arrangement",
          showInTypeName: false,
          values: SwerveArrangementValues
        }
      ],
      initialSelectionOption: "color",
      childOf: "robot",
      previewType: "ModuleVelocities"
    },
    {
      key: "rotationOverride",
      symbol: "360",
      showInTypeName: true,
      color: "#000000",
      darkColor: "#ffffff",
      sourceTypes: ["Rotation2d", "Rotation3d"],
      showDocs: true,
      options: [],
      childOf: "robot",
      previewType: "Rotation3d"
    },
    {
      key: "rotationOverrideLegacy",
      symbol: "360",
      showInTypeName: true,
      color: "#000000",
      darkColor: "#ffffff",
      sourceTypes: ["Number"],
      showDocs: false,
      options: [
        {
          key: "units",
          showInTypeName: false,
          values: ["radians", "degrees"]
        }
      ],
      childOf: "robot",
      previewType: "Rotation3d"
    },
    {
      key: "gamePiece",
      symbol: "chesspawn",
      showInTypeName: false,
      color: "#ffd700",
      sourceTypes: ["Pose3d", "Pose3d[]", "Transform3d", "Transform3d[]", "Translation3d", "Translation3d[]"],
      showDocs: true,
      options: [
        {
          key: "variant",
          showInTypeName: true,
          values: []
        }
      ],
      initialSelectionOption: "variant",
      previewType: "Pose3d"
    },
    {
      key: "trajectory",
      symbol: "conversionpath",
      showInTypeName: true,
      color: "color",
      sourceTypes: [
        "Pose2d[]",
        "Pose3d[]",
        "Transform2d[]",
        "Transform3d[]",
        "Translation2d[]",
        "Translation3d[]",
        "SwerveSample[]",
        "DifferentialSample[]",
        "Trajectory"
      ],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: NeonColors
        },
        {
          key: "size",
          showInTypeName: false,
          values: ["normal", "bold"]
        }
      ],
      previewType: "Translation3d"
    },
    {
      key: "heatmap",
      symbol: "map",
      showInTypeName: true,
      color: "#ff0000",
      sourceTypes: [
        "Pose2d",
        "Pose3d",
        "Pose2d[]",
        "Pose3d[]",
        "Transform2d",
        "Transform3d",
        "Transform2d[]",
        "Transform3d[]",
        "Translation2d",
        "Translation3d",
        "Translation2d[]",
        "Translation3d[]"
      ],
      showDocs: true,
      options: [
        {
          key: "timeRange",
          showInTypeName: false,
          values: ["enabled", "auto", "teleop", "teleop-no-endgame", "full", "visible"]
        }
      ],
      initialSelectionOption: "timeRange",
      previewType: null
    },
    {
      key: "aprilTag",
      symbol: "qrcode",
      showInTypeName: true,
      color: "#000000",
      darkColor: "#ffffff",
      sourceTypes: ["Pose3d", "Pose3d[]", "Transform3d", "Transform3d[]", "Trajectory"],
      showDocs: true,
      options: [
        {
          key: "variant",
          showInTypeName: true,
          values: []
        }
      ],
      parentKey: "aprilTag",
      initialSelectionOption: "variant",
      previewType: "Pose3d"
    },
    {
      key: "aprilTagIDs",
      symbol: "numbers",
      showInTypeName: true,
      color: "#000000",
      darkColor: "#ffffff",
      sourceTypes: ["NumberArray"],
      showDocs: true,
      options: [],
      childOf: "aprilTag",
      previewType: null
    },
    {
      key: "axes",
      symbol: "explore",
      showInTypeName: true,
      color: "#000000",
      darkColor: "#ffffff",
      sourceTypes: ["Pose3d", "Pose3d[]", "Transform3d", "Transform3d[]", "Trajectory"],
      showDocs: true,
      options: [],
      previewType: "Pose3d"
    },
    {
      key: "cone",
      symbol: "navigation",
      showInTypeName: true,
      color: "color",
      sourceTypes: [
        "Pose2d",
        "Pose3d",
        "Pose2d[]",
        "Pose3d[]",
        "Transform2d",
        "Transform3d",
        "Transform2d[]",
        "Transform3d[]",
        "Trajectory"
      ],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: NeonColors
        },
        {
          key: "position",
          showInTypeName: true,
          values: ["center", "back", "front"]
        }
      ],
      initialSelectionOption: "color",
      previewType: "Pose3d"
    },
    {
      key: "camera",
      symbol: "photocamera",
      showInTypeName: true,
      color: "color",
      sourceTypes: ["Pose3d", "Pose3d[]", "Transform3d", "Transform3d[]"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: NeonColors
        },
        {
          key: "fov",
          showInTypeName: false,
          values: ["default", "50", "60", "70", "80", "90", "100", "110", "120"]
        },
        {
          key: "aspectRatio",
          showInTypeName: false,
          values: ["fill", "4x3", "16x9", "16x10"]
        }
      ],
      initialSelectionOption: "color",
      parentKey: "camera",
      previewType: "Pose3d"
    }
  ]
};

export default Field3dController_Config;

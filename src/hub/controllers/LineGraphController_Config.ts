// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

import { GraphColors } from "../../shared/Colors";
import { SourceListConfig } from "../../shared/SourceListConfig";

export const LineGraphController_NumericConfig: SourceListConfig = {
  title: "hub.lineGraph.numericAxis",
  autoAdvance: "color",
  allowChildrenFromDrag: true,
  types: [
    {
      key: "stepped",
      symbol: "floor",
      showInTypeName: false,
      color: "color",
      sourceTypes: ["Number"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: GraphColors
        },
        {
          key: "size",
          showInTypeName: false,
          values: ["normal", "bold", "verybold"]
        }
      ]
    },
    {
      key: "smooth",
      symbol: "gesture",
      showInTypeName: false,
      color: "color",
      sourceTypes: ["Number"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: GraphColors
        },
        {
          key: "size",
          showInTypeName: false,
          values: ["normal", "bold", "verybold"]
        }
      ]
    },
    {
      key: "points",
      symbol: "scatterplot",
      showInTypeName: false,
      color: "color",
      sourceTypes: ["Number"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: GraphColors
        }
      ]
    }
  ]
};

export const LineGraphController_DiscreteConfig: SourceListConfig = {
  title: "hub.lineGraph.discreteFields",
  autoAdvance: "color",
  allowChildrenFromDrag: false,
  types: [
    {
      key: "stripes",
      symbol: "calendarviewweek",
      showInTypeName: false,
      color: "color",
      sourceTypes: ["Raw", "Boolean", "Number", "String", "BooleanArray", "NumberArray", "StringArray"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: GraphColors
        }
      ]
    },
    {
      key: "states",
      symbol: "conversionpath",
      showInTypeName: false,
      color: "color",
      sourceTypes: ["Boolean", "Number", "String"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: GraphColors
        }
      ]
    },
    {
      key: "graph",
      symbol: "earthquake",
      showInTypeName: false,
      color: "color",
      sourceTypes: ["Raw", "Boolean", "Number", "String", "BooleanArray", "NumberArray", "StringArray"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: GraphColors
        }
      ]
    },
    {
      key: "samples",
      symbol: "barcode",
      showInTypeName: false,
      color: "color",
      sourceTypes: ["Raw", "Boolean", "Number", "String", "BooleanArray", "NumberArray", "StringArray"],
      showDocs: true,
      options: [
        {
          key: "color",
          showInTypeName: false,
          values: GraphColors
        }
      ]
    },
    {
      key: "alerts",
      symbol: "list",
      showInTypeName: false,
      color: "#ffaa00",
      sourceTypes: ["Alerts"],
      showDocs: true,
      options: []
    },
    {
      key: "commandsV3",
      symbol: "menu",
      showInTypeName: false,
      color: "#3957dd",
      sourceTypes: ["Scheduler"],
      showDocs: true,
      options: [
        {
          key: "depth",
          showInTypeName: false,
          values: ["all", "roots", "1", "2", "3"]
        },
        {
          key: "minDuration",
          showInTypeName: false,
          values: ["0", "20", "50", "100", "250", "500", "1000"]
        },
        {
          key: "requirements",
          showInTypeName: false,
          values: ["all", "required", "none"]
        },
        {
          key: "colorScheme",
          showInTypeName: false,
          values: ["mechanism", "depth", "id"]
        },
        {
          key: "borders",
          showInTypeName: false,
          values: ["true", "false"]
        },
        {
          key: "defaultCommands",
          showInTypeName: false,
          values: ["show", "hide"]
        }
      ]
    }
  ]
};

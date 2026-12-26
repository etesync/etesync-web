// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { TaskPriorityType } from "../pim-types";

export const priorityOptions = [
  { value: TaskPriorityType.Undefined, label: "None" },
  { value: TaskPriorityType.Low, label: "Low" },
  { value: TaskPriorityType.Medium, label: "Medium" },
  { value: TaskPriorityType.High, label: "High" },
];

export const priorityClasses: Record<TaskPriorityType, { border: string; checked: string; text: string }> = {
  [TaskPriorityType.Undefined]: {
    border: "border-muted-foreground/60",
    checked: "data-[state=checked]:border-muted-foreground data-[state=checked]:bg-muted-foreground",
    text: "text-muted-foreground",
  },
  [TaskPriorityType.Low]: {
    border: "border-blue-500",
    checked: "data-[state=checked]:border-blue-500 data-[state=checked]:bg-blue-500",
    text: "text-blue-600 dark:text-blue-400",
  },
  [TaskPriorityType.Medium]: {
    border: "border-orange-500",
    checked: "data-[state=checked]:border-orange-500 data-[state=checked]:bg-orange-500",
    text: "text-orange-600 dark:text-orange-400",
  },
  [TaskPriorityType.High]: {
    border: "border-red-500",
    checked: "data-[state=checked]:border-red-500 data-[state=checked]:bg-red-500",
    text: "text-red-600 dark:text-red-400",
  },
};

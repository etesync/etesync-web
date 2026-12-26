// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import moment from "moment";

import type { TaskType } from "../pim-types";

export const TAG_PREFIX = "tag:";
export const COLLECTION_PREFIX = "col:";

export const UPCOMING_DAYS = 7;

function dueMoment(task: TaskType) {
  return task.dueDate ? moment(task.dueDate.toJSDate()) : undefined;
}

export function isDueToday(task: TaskType, now = moment()) {
  const due = dueMoment(task);
  return !!due && due.isSameOrBefore(now, "day");
}

export function isOverdue(task: TaskType, now = moment()) {
  const due = dueMoment(task);
  if (!due) {
    return false;
  }
  return task.dueDate!.isDate ? due.isBefore(now, "day") : due.isBefore(now);
}

/** Due from today until the end of the UPCOMING_DAYS-day window, not counting overdue tasks. */
export function isUpcoming(task: TaskType, now = moment()) {
  const due = dueMoment(task);
  if (!due || isOverdue(task, now)) {
    return false;
  }
  const end = now.clone().startOf("day").add(UPCOMING_DAYS, "days");
  return due.isBefore(end);
}

export function matchesFilter(task: TaskType, filterBy: string | null, now = moment()) {
  if (!filterBy) {
    return true;
  }
  if (filterBy.startsWith(TAG_PREFIX)) {
    return task.tags.includes(filterBy.slice(TAG_PREFIX.length));
  }
  if (filterBy.startsWith(COLLECTION_PREFIX)) {
    return task.collectionUid === filterBy.slice(COLLECTION_PREFIX.length);
  }
  switch (filterBy) {
    case "today":
      return isDueToday(task, now);
    case "upcoming":
      return isUpcoming(task, now);
    case "overdue":
      return isOverdue(task, now);
    default:
      return true;
  }
}

export interface TaskGroup {
  key: string;
  label: string;
  tasks: TaskType[];
}

export function dayLabel(day: moment.Moment, now = moment()) {
  if (day.isSame(now, "day")) {
    return "Today";
  }
  if (day.isSame(now.clone().add(1, "day"), "day")) {
    return "Tomorrow";
  }
  return day.format("dddd, MMMM D");
}

/** Splits the tasks of the Today and Upcoming views into sections; other views aren't grouped. */
export function groupTasks(tasks: TaskType[], filterBy: string | null, now = moment()): TaskGroup[] | null {
  if (filterBy === "today") {
    const overdue = tasks.filter((x) => isOverdue(x, now) && !dueMoment(x)!.isSame(now, "day"));
    if (overdue.length === 0) {
      return null;
    }
    const rest = tasks.filter((x) => !overdue.includes(x));
    return [
      { key: "overdue", label: "Overdue", tasks: overdue },
      { key: "today", label: "Today", tasks: rest },
    ].filter((x) => x.tasks.length > 0);
  }

  if (filterBy === "upcoming") {
    const groups = new Map<string, TaskGroup>();
    for (let i = 0; i < UPCOMING_DAYS; i++) {
      const day = now.clone().startOf("day").add(i, "days");
      const key = day.format("YYYY-MM-DD");
      groups.set(key, { key, label: dayLabel(day, now), tasks: [] });
    }
    for (const task of tasks) {
      groups.get(dueMoment(task)?.format("YYYY-MM-DD") ?? "")?.tasks.push(task);
    }
    return Array.from(groups.values()).filter((x) => x.tasks.length > 0);
  }

  return null;
}

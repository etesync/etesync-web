// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import moment from "moment";

import { TaskType } from "../pim-types";
import { groupTasks, isOverdue, isUpcoming, matchesFilter } from "./filters";

const now = moment("2030-01-10T10:00:00");

function task(summary: string, extra: string[] = [], collectionUid = "col1") {
  const ret = TaskType.parse(
    [
      "BEGIN:VCALENDAR",
      "BEGIN:VTODO",
      `UID:${summary}`,
      `SUMMARY:${summary}`,
      ...extra,
      "END:VTODO",
      "END:VCALENDAR",
    ].join("\r\n")
  );
  ret.collectionUid = collectionUid;
  return ret;
}

const yesterday = task("yesterday", ["DUE;VALUE=DATE:20300109"]);
const earlierToday = task("earlier today", ["DUE:20300110T080000"]);
const today = task("today", ["DUE;VALUE=DATE:20300110"]);
const tomorrow = task("tomorrow", ["DUE;VALUE=DATE:20300111"]);
const inSixDays = task("in six days", ["DUE:20300116T230000"]);
const inSevenDays = task("in seven days", ["DUE;VALUE=DATE:20300117"]);
const undated = task("undated", ["CATEGORIES:home"], "col2");
const all = [yesterday, earlierToday, today, tomorrow, inSixDays, inSevenDays, undated];

function names(filter: string | null) {
  return all.filter((x) => matchesFilter(x, filter, now)).map((x) => x.summary);
}

it("treats date-only tasks as overdue from the next day and timed ones once the time has passed", () => {
  expect(isOverdue(yesterday, now)).toBe(true);
  expect(isOverdue(earlierToday, now)).toBe(true);
  expect(isOverdue(today, now)).toBe(false);
  expect(isOverdue(undated, now)).toBe(false);
});

it("filters by smart list, collection and tag", () => {
  expect(names(null)).toHaveLength(all.length);
  expect(names("today")).toEqual(["yesterday", "earlier today", "today"]);
  expect(names("overdue")).toEqual(["yesterday", "earlier today"]);
  expect(names("upcoming")).toEqual(["today", "tomorrow", "in six days"]);
  expect(names("col:col2")).toEqual(["undated"]);
  expect(names("tag:home")).toEqual(["undated"]);
  expect(names("tag:work")).toEqual([]);
  expect(isUpcoming(inSevenDays, now)).toBe(false);
});

it("groups the upcoming view by day and the today view into overdue and today", () => {
  const upcoming = groupTasks(
    all.filter((x) => matchesFilter(x, "upcoming", now)),
    "upcoming",
    now
  )!;
  expect(upcoming.map((x) => [x.label, x.tasks.map((t) => t.summary)])).toEqual([
    ["Today", ["today"]],
    ["Tomorrow", ["tomorrow"]],
    ["Wednesday, January 16", ["in six days"]],
  ]);

  const todayGroups = groupTasks(
    all.filter((x) => matchesFilter(x, "today", now)),
    "today",
    now
  )!;
  expect(todayGroups.map((x) => [x.label, x.tasks.map((t) => t.summary)])).toEqual([
    ["Overdue", ["yesterday"]],
    ["Today", ["earlier today", "today"]],
  ]);

  expect(groupTasks([today], "today", now)).toBeNull();
  expect(groupTasks(all, null, now)).toBeNull();
});

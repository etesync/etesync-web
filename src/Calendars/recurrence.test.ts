// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest";
import ICAL from "ical.js";

import { describeRRule, rruleOptionsFromRecur } from "./recurrence";

// Wednesday
const start = new Date(2026, 2, 11, 10, 0);

function describe_(rule: string) {
  return describeRRule(rruleOptionsFromRecur(ICAL.Recur.fromString(rule)), start);
}

describe("describeRRule", () => {
  it.each([
    ["FREQ=DAILY", "Every day"],
    ["FREQ=DAILY;INTERVAL=3", "Every 3 days"],
    ["FREQ=WEEKLY", "Every week on Wednesday"],
    ["FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH", "Every 2 weeks on Monday, Thursday"],
    ["FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "Every weekday (Mon–Fri)"],
    ["FREQ=MONTHLY", "Every month on day 11"],
    ["FREQ=MONTHLY;BYMONTHDAY=1,15", "Every month on day 1, 15"],
    ["FREQ=MONTHLY;BYDAY=2WE", "Every month on the second Wednesday"],
    ["FREQ=MONTHLY;BYDAY=-1SA", "Every month on the last Saturday"],
    ["FREQ=MONTHLY;BYDAY=SA;BYSETPOS=-1", "Every month on the last Saturday"],
    ["FREQ=YEARLY", "Every year on March 11"],
    ["FREQ=YEARLY;BYMONTH=2;BYDAY=-1SA", "Every year on the last Saturday of February"],
    ["FREQ=DAILY;COUNT=5", "Every day, 5 times"],
    ["FREQ=WEEKLY;UNTIL=20260401", "Every week on Wednesday, until Apr 1, 2026"],
  ])("%s", (rule, text) => {
    expect(describe_(rule)).toBe(text);
  });
});

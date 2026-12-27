// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest";
import ICAL from "ical.js";

import {
  adaptPreset,
  describeRRule,
  matchPreset,
  presetOptions,
  presetRule,
  type RepeatPreset,
  rruleOptionsFromRecur,
} from "./recurrence";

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

function ruleString(preset: RepeatPreset, date: Date) {
  return new ICAL.Recur(presetRule(preset, date)!).toString();
}

function match(rule: string, date: Date) {
  return matchPreset(rruleOptionsFromRecur(ICAL.Recur.fromString(rule)), date);
}

describe("repeat presets", () => {
  // Tuesday, March 31 2026: the fifth and last Tuesday
  const lastTuesday = new Date(2026, 2, 31, 9, 0);

  it("lists the presets that fit the start date", () => {
    expect(presetOptions(start).map((x) => x.label)).toEqual([
      "Does not repeat",
      "Every day",
      "Every week on Wednesday",
      "Every month on the second Wednesday",
      "Every year on March 11",
      "Every weekday (Mon–Fri)",
      "Custom…",
    ]);
    expect(presetOptions(lastTuesday).map((x) => x.value)).toContain("monthly-last");
    expect(presetOptions(lastTuesday).map((x) => x.value)).not.toContain("monthly-nth");
    expect(presetOptions(new Date(2026, 2, 25)).map((x) => x.value)).toEqual(
      expect.arrayContaining(["monthly-nth", "monthly-last"])
    );
  });

  it.each([
    ["daily", "FREQ=DAILY"],
    ["weekly", "FREQ=WEEKLY;BYDAY=WE"],
    ["monthly-nth", "FREQ=MONTHLY;BYDAY=2WE"],
    ["yearly", "FREQ=YEARLY"],
    ["weekdays", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"],
  ] as [RepeatPreset, string][])("builds the %s rule", (preset, rule) => {
    expect(ruleString(preset, start)).toBe(rule);
    expect(match(rule, start)).toBe(preset);
  });

  it("builds the last weekday rule", () => {
    expect(ruleString("monthly-last", lastTuesday)).toBe("FREQ=MONTHLY;BYDAY=-1TU");
    expect(match("FREQ=MONTHLY;BYDAY=-1TU", lastTuesday)).toBe("monthly-last");
    expect(match("FREQ=MONTHLY;BYDAY=TU;BYSETPOS=-1", lastTuesday)).toBe("monthly-last");
  });

  it("recognizes equivalent rules", () => {
    expect(match("FREQ=WEEKLY", start)).toBe("weekly");
    expect(match("FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=11", start)).toBe("yearly");
    expect(match("FREQ=WEEKLY;BYDAY=FR,MO,TU,WE,TH", start)).toBe("weekdays");
  });

  it.each([
    "FREQ=DAILY;INTERVAL=2",
    "FREQ=DAILY;COUNT=3",
    "FREQ=WEEKLY;BYDAY=MO",
    "FREQ=MONTHLY;BYDAY=3WE",
    "FREQ=MONTHLY",
    "FREQ=WEEKLY;UNTIL=20260401",
  ])("shows %s as custom", (rule) => {
    expect(match(rule, start)).toBe("custom");
  });

  it("keeps monthly presets valid when the start moves", () => {
    expect(adaptPreset("monthly-last", start)).toBe("monthly-nth");
    expect(adaptPreset("monthly-nth", lastTuesday)).toBe("monthly-last");
    expect(adaptPreset("weekly", lastTuesday)).toBe("weekly");
  });
});

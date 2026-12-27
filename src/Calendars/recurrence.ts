// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import ICAL from "ical.js";
import moment from "moment";

import type { RRuleOptions } from "../widgets/RRule";

export const WEEKDAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const WORKWEEK = ["MO", "TU", "WE", "TH", "FR"];
const ORDINALS: Record<number, string> = { 1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth", [-1]: "last" };

export function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function weekdayName(code: string) {
  return moment.weekdays(WEEKDAY_CODES.indexOf(code));
}

export function parseByDay(value: string): { ordinal?: number; day: string } {
  const match = /^([+-]?\d+)?([A-Z]{2})$/.exec(value.toUpperCase());
  if (!match) {
    return { day: value };
  }
  return { ordinal: match[1] ? parseInt(match[1], 10) : undefined, day: match[2] };
}

function plural(n: number, unit: string) {
  return n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
}

function nthWeekday(byday: string[], bysetpos: number[]) {
  if (byday.length !== 1) {
    return undefined;
  }
  const parsed = parseByDay(byday[0]);
  const ordinal = parsed.ordinal ?? (bysetpos.length === 1 ? bysetpos[0] : undefined);
  if (ordinal === undefined || !ORDINALS[ordinal]) {
    return undefined;
  }
  return `the ${ORDINALS[ordinal]} ${weekdayName(parsed.day)}`;
}

function untilDate(until: unknown) {
  if (!until) {
    return undefined;
  }
  const time = until instanceof ICAL.Time ? until : ICAL.Time.fromString(String(until), null);
  return moment(time.toJSDate()).format("ll");
}

export function rruleOptionsFromRecur(recur: ICAL.Recur): RRuleOptions {
  const ret = recur.toJSON() as RRuleOptions;
  if (recur.until) {
    ret.until = recur.until;
  }
  return ret;
}

/** Describes a recurrence rule in words, e.g. "Every 2 weeks on Monday, Wednesday, 5 times". */
export function describeRRule(rrule: RRuleOptions, start: Date): string {
  const interval = rrule.interval ?? 1;
  const byday = toArray(rrule.byday as string | string[]).map((x) => x.toUpperCase());
  const bysetpos = toArray(rrule.bysetpos as number | number[]).map(Number);
  const bymonthday = toArray(rrule.bymonthday as number | number[]).map(Number);
  const bymonth = toArray(rrule.bymonth as number | number[]).map(Number);
  let text: string;

  switch (rrule.freq) {
    case "DAILY":
      text = plural(interval, "day");
      break;
    case "WEEKLY": {
      const days = byday.length > 0 ? byday.map((x) => parseByDay(x).day) : [WEEKDAY_CODES[start.getDay()]];
      if (interval === 1 && days.length === 5 && WORKWEEK.every((x) => days.includes(x))) {
        text = "Every weekday (Mon–Fri)";
      } else {
        text = `${plural(interval, "week")} on ${days.map(weekdayName).join(", ")}`;
      }
      break;
    }
    case "MONTHLY": {
      const nth = nthWeekday(byday, bysetpos);
      if (nth) {
        text = `${plural(interval, "month")} on ${nth}`;
      } else {
        const days = bymonthday.length > 0 ? bymonthday : [start.getDate()];
        text = `${plural(interval, "month")} on day ${days.join(", ")}`;
      }
      break;
    }
    case "YEARLY": {
      const nth = nthWeekday(byday, bysetpos);
      const months = bymonth.length > 0 ? bymonth : [start.getMonth() + 1];
      const monthNames = months.map((x) => moment.months(x - 1)).join(", ");
      if (nth) {
        text = `${plural(interval, "year")} on ${nth} of ${monthNames}`;
      } else if (bymonth.length > 1) {
        text = `${plural(interval, "year")} in ${monthNames}`;
      } else {
        const day = bymonthday.length === 1 ? bymonthday[0] : start.getDate();
        text = `${plural(interval, "year")} on ${moment({ year: 2000, month: months[0] - 1, day }).format("MMMM D")}`;
      }
      break;
    }
    default:
      text = `Repeats ${String(rrule.freq ?? "").toLowerCase()}`;
  }

  if (rrule.count) {
    text += rrule.count === 1 ? ", once" : `, ${rrule.count} times`;
  } else if (rrule.until) {
    text += `, until ${untilDate(rrule.until)}`;
  }
  return text;
}

export type RepeatPreset =
  "none" | "daily" | "weekly" | "monthly-nth" | "monthly-last" | "yearly" | "weekdays" | "custom";

function nthOfMonth(start: Date) {
  return Math.ceil(start.getDate() / 7);
}

function isLastOfMonth(start: Date) {
  return start.getDate() + 7 > moment(start).daysInMonth();
}

export function presetOptions(start: Date): { value: RepeatPreset; label: string }[] {
  const weekday = moment(start).format("dddd");
  const ret: { value: RepeatPreset; label: string }[] = [
    { value: "none", label: "Does not repeat" },
    { value: "daily", label: "Every day" },
    { value: "weekly", label: `Every week on ${weekday}` },
  ];
  if (nthOfMonth(start) <= 4) {
    ret.push({ value: "monthly-nth", label: `Every month on the ${ORDINALS[nthOfMonth(start)]} ${weekday}` });
  }
  if (isLastOfMonth(start)) {
    ret.push({ value: "monthly-last", label: `Every month on the last ${weekday}` });
  }
  ret.push(
    { value: "yearly", label: `Every year on ${moment(start).format("MMMM D")}` },
    { value: "weekdays", label: "Every weekday (Mon–Fri)" },
    { value: "custom", label: "Custom…" }
  );
  return ret;
}

/** The rule of a preset for an event starting at the given date, or undefined for "none" and "custom". */
export function presetRule(preset: RepeatPreset, start: Date): RRuleOptions | undefined {
  const weekday = WEEKDAY_CODES[start.getDay()];
  switch (preset) {
    case "daily":
      return { freq: "DAILY" };
    case "weekly":
      return { freq: "WEEKLY", byday: [weekday] } as RRuleOptions;
    case "monthly-nth":
      return { freq: "MONTHLY", byday: [`${nthOfMonth(start)}${weekday}`] } as RRuleOptions;
    case "monthly-last":
      return { freq: "MONTHLY", byday: [`-1${weekday}`] } as RRuleOptions;
    case "yearly":
      return { freq: "YEARLY" };
    case "weekdays":
      return { freq: "WEEKLY", byday: WORKWEEK } as RRuleOptions;
    default:
      return undefined;
  }
}

/** Keeps a preset valid when the start moves, e.g. "last Friday" when the new date isn't in the last week. */
export function adaptPreset(preset: RepeatPreset, start: Date): RepeatPreset {
  if (preset === "monthly-nth" && nthOfMonth(start) > 4) {
    return "monthly-last";
  } else if (preset === "monthly-last" && !isLastOfMonth(start)) {
    return "monthly-nth";
  }
  return preset;
}

function sameRule(a: RRuleOptions, b: RRuleOptions) {
  const normalize = (rule: RRuleOptions) => {
    const ret: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(rule)) {
      if (key === "interval" || key === "wkst" || value === undefined || value === null) {
        continue;
      }
      ret[key] = toArray(value as unknown)
        .map((x) => String(x).toUpperCase())
        .sort();
    }
    return JSON.stringify(Object.entries(ret).sort());
  };
  return normalize(a) === normalize(b);
}

/** The preset that an existing rule is, or "custom". */
export function matchPreset(rrule: RRuleOptions | undefined, start: Date): RepeatPreset {
  if (!rrule) {
    return "none";
  }
  if ((rrule.interval ?? 1) !== 1 || rrule.count || rrule.until) {
    return "custom";
  }
  const candidates: RepeatPreset[] = ["daily", "weekly", "monthly-nth", "monthly-last", "yearly", "weekdays"];
  for (const preset of candidates) {
    if (preset === "monthly-nth" && nthOfMonth(start) > 4) {
      continue;
    }
    if (preset === "monthly-last" && !isLastOfMonth(start)) {
      continue;
    }
    if (sameRule(rrule, presetRule(preset, start)!)) {
      return preset;
    }
  }
  const weekday = WEEKDAY_CODES[start.getDay()];
  const equivalents: [RepeatPreset, RRuleOptions][] = [
    ["weekly", { freq: "WEEKLY" }],
    ["yearly", { freq: "YEARLY", bymonth: [start.getMonth() + 1], bymonthday: [start.getDate()] } as RRuleOptions],
    ["monthly-nth", { freq: "MONTHLY", byday: [weekday], bysetpos: [nthOfMonth(start)] } as RRuleOptions],
    ["monthly-last", { freq: "MONTHLY", byday: [weekday], bysetpos: [-1] } as RRuleOptions],
  ];
  for (const [preset, rule] of equivalents) {
    if (presetOptions(start).some((x) => x.value === preset) && sameRule(rrule, rule)) {
      return preset;
    }
  }
  return "custom";
}

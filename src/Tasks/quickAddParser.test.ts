// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import moment from "moment";

import { TaskPriorityType } from "../pim-types";
import { describeDue } from "./dates";
import { type QuickAddPart, parseQuickAdd } from "./quickAddParser";

// Thursday, January 10th 2030, 10:00 local time
const now = new Date(2030, 0, 10, 10, 0);

function parse(text: string, locale = "en-us", ignore?: QuickAddPart[]) {
  return parseQuickAdd(text, { now, locale, ignore: ignore && new Set(ignore) });
}

function due(text: string, locale = "en-us") {
  const ret = parse(text, locale).due;
  return ret && { at: moment(ret.date).format("YYYY-MM-DD HH:mm"), hasTime: ret.hasTime };
}

function day(text: string, locale = "en-us") {
  const ret = due(text, locale);
  return ret && (ret.hasTime ? ret.at : ret.at.slice(0, 10));
}

describe("dates", () => {
  it("understands relative days", () => {
    expect(day("Water plants today")).toBe("2030-01-10");
    expect(day("Water plants tomorrow")).toBe("2030-01-11");
    expect(day("Water plants in 3 days")).toBe("2030-01-13");
    expect(day("in 2 weeks: renew passport")).toBe("2030-01-24");
  });

  it("takes weekdays to mean the next one, or today", () => {
    expect(day("Gym monday")).toBe("2030-01-14");
    expect(day("Gym on Friday")).toBe("2030-01-11");
    expect(day("Gym next friday")).toBe("2030-01-18");
    expect(day("Gym thursday")).toBe("2030-01-10");
  });

  it("takes next week to mean next Monday", () => {
    expect(day("Plan sprint next week")).toBe("2030-01-14");
    expect(due("Plan sprint next week")!.hasTime).toBe(false);
  });

  it("understands month names, rolling over to next year when the day has passed", () => {
    expect(day("Dentist Jan 15")).toBe("2030-01-15");
    expect(day("Dentist Jan 5")).toBe("2031-01-05");
    expect(day("Taxes by April 15")).toBe("2030-04-15");
    expect(day("Party 5 March")).toBe("2030-03-05");
  });

  it("understands times, alone or with a day", () => {
    expect(day("Call mom 5pm")).toBe("2030-01-10 17:00");
    expect(day("Call mom at 17:00")).toBe("2030-01-10 17:00");
    expect(day("Call mom tomorrow at 5pm")).toBe("2030-01-11 17:00");
    expect(day("Call mom 9am")).toBe("2030-01-11 09:00");
    expect(day("Call mom Jan 15 8:30am")).toBe("2030-01-15 08:30");
    expect(due("Call mom tomorrow")!.hasTime).toBe(false);
  });

  it("reads numeric dates in the order of the locale", () => {
    expect(day("Party 2/3", "en-us")).toBe("2030-02-03");
    expect(day("Party 2/3", "en-gb")).toBe("2030-03-02");
    expect(day("Party 25/12", "en-gb")).toBe("2030-12-25");
    expect(day("Party tomorrow", "en-gb")).toBe("2030-01-11");
  });

  it("strips the date and its connecting word from the title", () => {
    expect(parse("Call mom tomorrow at 5pm").title).toBe("Call mom");
    expect(parse("Pay rent on Friday").title).toBe("Pay rent");
    expect(parse("Taxes by April 15").title).toBe("Taxes");
    expect(parse("tomorrow water the plants").title).toBe("water the plants");
    expect(parse("Submit report due Jan 15 please").title).toBe("Submit report please");
  });

  it("leaves titles alone when they merely contain numbers or date-like words", () => {
    for (const text of [
      "Call May about the report",
      "may the force be with you",
      "Buy 3 apples",
      "Read chapter 5",
      "Fix bug 1234",
      "Release version 2.0",
      "Order 2 pizzas at 8",
      "Watch March of the Penguins",
      "Read the Sun newspaper",
      "Sat exam prep",
      "2 hours of work",
      "Second thing",
      "Book room 101",
    ]) {
      const ret = parse(text);
      expect(ret.due, text).toBeUndefined();
      expect(ret.title, text).toBe(text);
    }
  });

  it("accepts abbreviated weekdays after on, this or next", () => {
    expect(day("Exam on sat")).toBe("2030-01-12");
    expect(parse("Exam on sat").title).toBe("Exam");
  });

  it("keeps the text when the date would leave nothing else", () => {
    expect(parse("tomorrow")).toEqual({ title: "tomorrow", tags: [] });
  });
});

describe("priority and tags", () => {
  it("understands priority words and numbers", () => {
    expect(parse("Pay rent !high").priority).toBe(TaskPriorityType.High);
    expect(parse("Pay rent !1").priority).toBe(TaskPriorityType.High);
    expect(parse("Pay rent !medium").priority).toBe(TaskPriorityType.Medium);
    expect(parse("Pay rent !2").priority).toBe(TaskPriorityType.Medium);
    expect(parse("Pay rent !LOW").priority).toBe(TaskPriorityType.Low);
    expect(parse("Pay rent !3").priority).toBe(TaskPriorityType.Low);
    expect(parse("!high Pay rent").title).toBe("Pay rent");
  });

  it("ignores exclamation marks that aren't priorities", () => {
    for (const text of ["Wow!", "Do it now!!", "Pay rent !4", "Pay rent!high"]) {
      const ret = parse(text);
      expect(ret.priority, text).toBeUndefined();
      expect(ret.title, text).toBe(text);
    }
  });

  it("collects tags, without duplicates, and leaves numbers like issue references", () => {
    const ret = parse("Fix issue #123 #work #urgent #work");
    expect(ret.tags).toEqual(["work", "urgent"]);
    expect(ret.title).toBe("Fix issue #123");
    expect(parse("Café #maison").tags).toEqual(["maison"]);
    expect(parse("C# course").tags).toEqual([]);
    expect(parse("C# course").title).toBe("C# course");
  });

  it("combines everything", () => {
    const ret = parse("Call mom tomorrow 5pm !high #family #home");
    expect(ret.title).toBe("Call mom");
    expect(ret.priority).toBe(TaskPriorityType.High);
    expect(ret.tags).toEqual(["family", "home"]);
    expect(moment(ret.due!.date).format("YYYY-MM-DD HH:mm")).toBe("2030-01-11 17:00");
  });

  it("can ignore what was recognised", () => {
    const ret = parse("Meet at the Friday market #home !low", "en-us", ["due", "tags"]);
    expect(ret.title).toBe("Meet at the Friday market #home");
    expect(ret.due).toBeUndefined();
    expect(ret.tags).toEqual([]);
    expect(ret.priority).toBe(TaskPriorityType.Low);
  });
});

describe("describeDue", () => {
  it("describes days relative to today", () => {
    expect(describeDue(new Date(2030, 0, 10), false, now)).toBe("Today");
    expect(describeDue(new Date(2030, 0, 11, 17), true, now)).toBe("Tomorrow 5:00 PM");
    expect(describeDue(new Date(2030, 0, 14), false, now)).toBe("Monday");
    expect(describeDue(new Date(2030, 1, 3), false, now)).toBe("Feb 3");
    expect(describeDue(new Date(2031, 0, 5), false, now)).toBe("Jan 5, 2031");
  });
});

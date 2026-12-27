// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as chrono from "chrono-node";

import { TaskPriorityType } from "../pim-types";
import { nextMonday } from "./dates";

export type QuickAddPart = "due" | "priority" | "tags";

export interface QuickAddResult {
  title: string;
  due?: { date: Date; hasTime: boolean; text: string };
  priority?: TaskPriorityType;
  tags: string[];
}

interface Options {
  locale?: string;
  now?: Date;
  ignore?: ReadonlySet<QuickAddPart>;
}

const priorityWords: Record<string, TaskPriorityType> = {
  high: TaskPriorityType.High,
  "1": TaskPriorityType.High,
  medium: TaskPriorityType.Medium,
  med: TaskPriorityType.Medium,
  "2": TaskPriorityType.Medium,
  low: TaskPriorityType.Low,
  "3": TaskPriorityType.Low,
};

const priorityRegex = /(^|\s)!(high|medium|med|low|[123])(?=\s|$)/gi;
// A tag needs at least one letter, so "issue #123" stays in the title.
const tagRegex = /(^|\s)#([\p{L}\p{N}_-]*\p{L}[\p{L}\p{N}_-]*)(?=\s|$)/gu;

// Abbreviations that are also ordinary words or show up in titles; they only count after "on", "this" or "next".
const ambiguousWords = new Set(["mon", "tue", "tues", "wed", "thu", "thur", "thurs", "fri", "sat", "sun"]);
const connectors = /\s+(on|at|by|due|until|before)\s*$/i;

function parserFor(locale?: string) {
  return locale?.toLowerCase() === "en-gb" ? chrono.en.GB : chrono.en.casual;
}

function acceptable(result: chrono.ParsedResult) {
  const text = result.text.trim().toLowerCase();
  const start = result.start;

  if (ambiguousWords.has(text)) {
    return false;
  }
  // "March of the penguins": a month on its own isn't a due date.
  if (
    !start.isCertain("day") &&
    !start.isCertain("weekday") &&
    !start.isCertain("hour") &&
    !/^(today|tonight|tomorrow)/.test(text)
  ) {
    return false;
  }
  // "2 hours of work": durations only count as "in 2 hours".
  if (/^\d+\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)$/.test(text)) {
    return false;
  }
  // "Order 2 pizzas at 8": a bare number is too ambiguous to be a time.
  if (/^(at\s+)?\d{1,2}$/.test(text)) {
    return false;
  }
  if (/\bago$/.test(text) || /^(right )?now$/.test(text)) {
    return false;
  }
  return true;
}

function tidy(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

export function parseQuickAdd(input: string, options: Options = {}): QuickAddResult {
  const ignore = options.ignore ?? new Set();
  const now = options.now ?? new Date();
  let title = input;
  const result: QuickAddResult = { title: "", tags: [] };

  if (!ignore.has("priority")) {
    title = title.replace(priorityRegex, (_match, lead: string, word: string) => {
      result.priority ??= priorityWords[word.toLowerCase()];
      return lead;
    });
  }

  if (!ignore.has("tags")) {
    title = title.replace(tagRegex, (_match, lead: string, tag: string) => {
      if (!result.tags.includes(tag)) {
        result.tags.push(tag);
      }
      return lead;
    });
  }

  if (!ignore.has("due")) {
    const parsed = parserFor(options.locale).parse(title, { instant: now }, { forwardDate: true }).find(acceptable);
    if (parsed) {
      const start = parsed.start;
      const hasTime = start.isCertain("hour");
      let date = start.date();
      if (/^next week$/i.test(parsed.text.trim())) {
        date = nextMonday(now);
      }
      result.due = { date, hasTime, text: parsed.text };
      const before = title.slice(0, parsed.index).replace(connectors, "");
      title = `${before} ${title.slice(parsed.index + parsed.text.length)}`;
    }
  }

  result.title = tidy(title);
  if (!result.title) {
    // Nothing would be left to name the task, so take the text as it is.
    return { title: tidy(input), tags: [] };
  }
  return result;
}

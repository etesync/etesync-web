// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type { ContactType } from "../pim-types";

import { type ContactDate, contactDates } from "./dates";

export interface UpcomingDate {
  contact: ContactType;
  label: "Birthday" | "Anniversary";
  date: ContactDate;
  /** The next occurrence, as a local date. */
  next: Date;
  /** Days from today until `next`; 0 is today. */
  days: number;
  /** The age, or the number of years since the anniversary, if the year is known. */
  years?: number;
}

function isLeap(year: number) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function dayNumber(year: number, month: number, day: number) {
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/** Birthdays and anniversaries in the next `days` days (today included), soonest first. */
export function upcomingDates(contacts: ContactType[], today: Date, days = 30): UpcomingDate[] {
  const year = today.getFullYear();
  const todayNumber = dayNumber(year, today.getMonth() + 1, today.getDate());
  const ret: UpcomingDate[] = [];

  for (const contact of contacts) {
    if (contact.group) {
      continue;
    }
    for (const { label, date } of contactDates(contact.comp)) {
      if (!date || (label !== "Birthday" && label !== "Anniversary")) {
        continue;
      }
      // Year-less dates and people born on February 29 are celebrated on the 28th in other years.
      const occurrence = (y: number) => (date.month === 2 && date.day === 29 && !isLeap(y) ? 28 : date.day);
      let nextYear = year;
      let diff = dayNumber(year, date.month, occurrence(year)) - todayNumber;
      if (diff < 0) {
        nextYear = year + 1;
        diff = dayNumber(nextYear, date.month, occurrence(nextYear)) - todayNumber;
      }
      if (diff > days) {
        continue;
      }
      const years = date.year !== undefined ? nextYear - date.year : undefined;
      ret.push({
        contact,
        label,
        date,
        next: new Date(nextYear, date.month - 1, occurrence(nextYear)),
        days: diff,
        years: years !== undefined && years > 0 ? years : undefined,
      });
    }
  }

  return ret.sort((a, b) => a.days - b.days || a.contact.fn.localeCompare(b.contact.fn));
}

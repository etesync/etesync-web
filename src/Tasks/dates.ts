// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import ICAL from "ical.js";
import moment from "moment";

import { getCurrentTimezone } from "../helpers";
import { timezoneLoadFromName } from "../pim-types";

/** A due date as the user means it: either a whole day or a moment in their timezone. */
export function icalDue(date: Date, hasTime: boolean) {
  if (!hasTime) {
    return ICAL.Time.fromData({
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      isDate: true,
    });
  }
  const ret = ICAL.Time.fromJSDate(date, false);
  const timezone = timezoneLoadFromName(getCurrentTimezone());
  return timezone ? ret.convertToZone(timezone) : ret;
}

export function nextMonday(now = new Date()) {
  const ret = moment(now).startOf("day");
  return ret.add((8 - ret.isoWeekday()) % 7 || 7, "days").toDate();
}

/** A short, relative description of a day, e.g. "Today", "Tomorrow", "Friday" or "Jan 5". */
export function shortDay(date: Date, now = new Date()) {
  const day = moment(date);
  const today = moment(now).startOf("day");
  const diff = day.clone().startOf("day").diff(today, "days");
  if (diff === 0) {
    return "Today";
  } else if (diff === 1) {
    return "Tomorrow";
  } else if (diff === -1) {
    return "Yesterday";
  } else if (diff > 1 && diff < 7) {
    return day.format("dddd");
  } else if (day.year() === today.year()) {
    return day.format("MMM D");
  }
  return day.format("MMM D, YYYY");
}

export function describeDue(date: Date, hasTime: boolean, now = new Date()) {
  const day = shortDay(date, now);
  return hasTime ? `${day} ${moment(date).format("LT")}` : day;
}

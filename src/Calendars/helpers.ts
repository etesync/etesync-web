// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import * as Etebase from "etebase";
import Color from "color";
import moment from "moment";
import type { View } from "react-big-calendar";
import ICAL from "ical.js";

import { type CachedCollection, defaultColor } from "../Pim/helpers";
import { type EventType, timezoneLoadFromName } from "../pim-types";
import { getCurrentTimezone } from "../helpers";

export function textColorFor(background: string) {
  try {
    return Color(background).isLight() ? "#1c1917" : "#ffffff";
  } catch {
    return undefined;
  }
}

export function collectionColor(collection: CachedCollection) {
  return collection.metadata.color || defaultColor;
}

export function isWritable(collection: CachedCollection) {
  return collection.collection.accessLevel !== Etebase.CollectionAccessLevel.ReadOnly;
}

/** The calendar for new events: the chosen default if it's still writable, otherwise the first writable one. */
export function defaultCalendar(writable: CachedCollection[], setting?: string) {
  return (writable.find((x) => x.collection.uid === setting) ?? writable[0])?.collection.uid;
}

export const AGENDA_LENGTH = 30;

export function visibleRange(date: Date, view: View): { from: Date; to: Date } {
  const m = moment(date);
  switch (view) {
    case "day":
      return { from: m.clone().startOf("day").toDate(), to: m.clone().endOf("day").toDate() };
    case "week":
    case "work_week":
      return { from: m.clone().startOf("week").toDate(), to: m.clone().endOf("week").toDate() };
    case "agenda":
      return {
        from: m.clone().startOf("day").toDate(),
        to: m
          .clone()
          .add(AGENDA_LENGTH - 1, "days")
          .endOf("day")
          .toDate(),
      };
    default:
      return { from: m.clone().startOf("month").toDate(), to: m.clone().endOf("month").toDate() };
  }
}

const phoneQuery = "(max-width: 639px)";

export function useIsPhone() {
  const [isPhone, setIsPhone] = React.useState(() => window.matchMedia(phoneQuery).matches);
  React.useEffect(() => {
    const query = window.matchMedia(phoneQuery);
    const onChange = () => setIsPhone(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return isPhone;
}

/** The given moment as an iCalendar time in the timezone (all-day: the local date of it). */
export function icalTimeAt(date: Date, allDay: boolean, timezone: string | null) {
  if (allDay) {
    return ICAL.Time.fromData({
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      isDate: true,
    });
  }
  const zone = timezoneLoadFromName(timezone);
  if (!zone) {
    return ICAL.Time.fromJSDate(date, false);
  }
  return ICAL.Time.fromJSDate(date, true).convertToZone(zone);
}

export function formatSlot(start: Date, end: Date, allDay: boolean) {
  const mStart = moment(start);
  const mEnd = moment(end);
  if (allDay) {
    const last = mEnd.clone().subtract(1, "day");
    if (!last.isAfter(mStart, "day")) {
      return `${mStart.format("dddd, MMMM D")} · All day`;
    }
    return `${mStart.format("ddd, MMM D")} – ${last.format("ddd, MMM D")} · All day`;
  }
  if (mStart.isSame(mEnd, "day")) {
    return `${mStart.format("dddd, MMMM D")} · ${mStart.format("LT")} – ${mEnd.format("LT")}`;
  }
  return `${mStart.format("ddd, MMM D, LT")} – ${mEnd.format("ddd, MMM D, LT")}`;
}

function timeInZoneOf(date: Date, reference: ICAL.Time | null | undefined) {
  const zone = reference && !reference.isDate ? reference.zone : undefined;
  if (!zone || zone === ICAL.Timezone.localTimezone) {
    return ICAL.Time.fromJSDate(date, false);
  }
  return ICAL.Time.fromJSDate(date, true).convertToZone(zone);
}

/** Returns a copy of the event moved to the given time, keeping its timezone. */
export function movedEvent(event: EventType, start: Date, end: Date, allDay: boolean) {
  const ret = event.clone();
  if (allDay) {
    ret.startDate = icalTimeAt(start, true, null);
    ret.endDate = icalTimeAt(end, true, null);
  } else if (event.allDay) {
    const timezone = getCurrentTimezone();
    ret.startDate = icalTimeAt(start, false, timezone);
    ret.endDate = icalTimeAt(end, false, timezone);
  } else {
    ret.startDate = timeInZoneOf(start, event.startDate);
    ret.endDate = timeInZoneOf(end, event.endDate ?? event.startDate);
  }
  ret.component.updatePropertyWithValue("last-modified", ICAL.Time.now());
  return ret;
}

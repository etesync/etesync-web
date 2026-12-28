// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import moment from "moment";
import { useSelector } from "react-redux";

import type { StoreState } from "../store";

export const MAX_GUTTER_ZONES = 2;

const emptyZones: string[] = [];

export function localZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(zone: string) {
  let formatter = partsFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    partsFormatters.set(zone, formatter);
  }
  return formatter;
}

export function isValidZone(zone: string) {
  try {
    partsFormatter(zone);
    return true;
  } catch {
    return false;
  }
}

function wallParts(zone: string, instant: Date) {
  const parts: Record<string, number> = {};
  for (const part of partsFormatter(zone).formatToParts(instant)) {
    if (part.type !== "literal") {
      parts[part.type] = Number(part.value);
    }
  }
  return parts;
}

/** A Date whose local fields show the wall clock time of the instant in the zone. */
export function wallClock(zone: string, instant: Date) {
  const p = wallParts(zone, instant);
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/** The zone's offset from UTC at the instant, in minutes. */
export function zoneOffset(zone: string, instant: Date) {
  const p = wallParts(zone, instant);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

export function formatOffsetDiff(minutes: number) {
  if (minutes === 0) {
    return "Same time";
  }
  const sign = minutes > 0 ? "+" : "\u2212";
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const rest = abs % 60;
  if (hours === 0) {
    return `${sign}${rest}m`;
  }
  return rest ? `${sign}${hours}h ${rest}m` : `${sign}${hours}h`;
}

export function zoneCity(zone: string) {
  const city = zone.split("/").pop() ?? zone;
  return city.replace(/_/g, " ");
}

/** A short name of the zone at the instant, like "EST", or "GMT+5:30" when it has none. */
export function zoneAbbreviation(zone: string, instant: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" }).formatToParts(instant);
  return parts.find((x) => x.type === "timeZoneName")?.value ?? zone;
}

export function formatTime(date: Date) {
  return moment(date).format("LT");
}

export function useExtraZones() {
  const zones = useSelector((state: StoreState) => state.settings.calendarTimezones) ?? emptyZones;
  return React.useMemo(() => {
    const local = localZone();
    return zones.filter((x) => x !== local && isValidZone(x));
  }, [zones]);
}

export function useNow() {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      const msToNextMinute = 60000 - (Date.now() % 60000);
      timer = setTimeout(() => {
        setNow(new Date());
        schedule();
      }, msToNextMinute + 50);
    }
    schedule();
    return () => clearTimeout(timer);
  }, []);
  return now;
}

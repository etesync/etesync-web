// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import ICAL from "ical.js";
import moment from "moment";

export interface ContactDate {
  year?: number;
  /** 1-12 */
  month: number;
  day: number;
}

export interface LabeledDate {
  label: string;
  date?: ContactDate;
  raw: string;
}

export function isValidDate(date: ContactDate) {
  const { year, month, day } = date;
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1) {
    return false;
  }
  if (year !== undefined && (!Number.isInteger(year) || year < 0 || year > 9999)) {
    return false;
  }
  return day <= daysInMonth(month, year);
}

function daysInMonth(month: number, year?: number) {
  if (month === 2) {
    // A year-less February 29 is a valid birthday.
    const leap = year === undefined || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function rawValue(prop: ICAL.Property): string {
  const value = prop.toJSON()[3];
  return value === undefined || value === null ? "" : String(value);
}

function parseText(text: string): ContactDate | undefined {
  let match = /^(\d{4})-?(\d{2})-?(\d{2})(?:T.*)?$/.exec(text);
  if (match) {
    return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  }
  match = /^--(\d{2})-?(\d{2})$/.exec(text);
  if (match) {
    return { month: Number(match[1]), day: Number(match[2]) };
  }
  return undefined;
}

export function parseContactDate(prop: ICAL.Property): ContactDate | undefined {
  let date: ContactDate | undefined;
  try {
    const value = prop.getFirstValue() as unknown;
    if (value && typeof value === "object" && "day" in value && "month" in value) {
      const time = value as ICAL.VCardTime;
      if (time.month && time.day) {
        date = { year: time.year ?? undefined, month: time.month, day: time.day };
      }
    }
  } catch {
    // Fall back to parsing the raw text below.
  }
  date = date ?? parseText(rawValue(prop).trim());
  if (!date) {
    return undefined;
  }

  // iOS stores year-less dates with this parameter and a placeholder year.
  const omitYear = prop.getParameter("x-apple-omit-year");
  if (omitYear !== undefined && omitYear !== null && Number(omitYear) === date.year) {
    date = { month: date.month, day: date.day };
  }
  return isValidDate(date) ? date : undefined;
}

export function formatContactDate(date: ContactDate) {
  if (date.year !== undefined) {
    return moment({ year: date.year, month: date.month - 1, day: date.day }).format("LL");
  }
  return new Intl.DateTimeFormat(moment.locale(), { month: "long", day: "numeric" }).format(
    new Date(2000, date.month - 1, date.day)
  );
}

const pad = (num: number, len = 2) => num.toString().padStart(len, "0");

export function isVCard3(comp: ICAL.Component) {
  return comp.getFirstPropertyValue("version") === "3.0";
}

/** The properties the form edits as the anniversary, in order of preference. */
export const anniversaryProps = ["anniversary", "x-anniversary"];

/**
 * Replaces the date stored in `propNames` with `date`, written in the form that's valid for the contact's vCard
 * version: vCard 4 supports year-less dates natively, vCard 3 only through the iOS X-APPLE-OMIT-YEAR convention.
 */
export function setContactDate(comp: ICAL.Component, propNames: string[], date: ContactDate | undefined) {
  for (const name of propNames) {
    comp.removeAllProperties(name);
  }
  if (!date) {
    return;
  }

  const monthDay = `${pad(date.month)}-${pad(date.day)}`;
  if (!isVCard3(comp)) {
    const value = date.year !== undefined ? `${pad(date.year, 4)}-${monthDay}` : `--${monthDay}`;
    comp.addProperty(new ICAL.Property([propNames[0], {}, "date-and-or-time", value]));
    return;
  }

  const name = propNames[propNames.length - 1];
  const omitYear = "1604";
  const params = date.year === undefined ? { "x-apple-omit-year": omitYear } : {};
  const value = `${date.year !== undefined ? pad(date.year, 4) : omitYear}-${monthDay}`;
  comp.addProperty(new ICAL.Property([name, params, name === "bday" ? "date" : "unknown", value]));
}

function readableAppleLabel(label: string) {
  const match = /^_\$!<(.*)>!\$_$/.exec(label);
  if (!match) {
    return label;
  }
  return match[1].replace(/([a-z])([A-Z])/g, "$1 $2");
}

function groupOf(prop: ICAL.Property) {
  const group = prop.getParameter("group");
  return typeof group === "string" ? group.toLowerCase() : undefined;
}

/** The label properties that belong to a custom (X-ABDATE) date, so they aren't shown separately. */
export function customDateLabelProps(comp: ICAL.Component) {
  const groups = new Set(comp.getAllProperties("x-abdate").map(groupOf));
  return comp.getAllProperties("x-ablabel").filter((prop) => {
    const group = groupOf(prop);
    return group !== undefined && groups.has(group);
  });
}

/** Custom dates as stored by Apple: `item1.X-ABDATE:2010-06-01` paired with `item1.X-ABLabel:Wedding`. */
export function customDates(comp: ICAL.Component): LabeledDate[] {
  const labels = comp.getAllProperties("x-ablabel");
  return comp.getAllProperties("x-abdate").map((prop) => {
    const group = groupOf(prop);
    const labelProp = group !== undefined ? labels.find((x) => groupOf(x) === group) : undefined;
    const label = labelProp ? readableAppleLabel(rawValue(labelProp).trim()) : "";
    return { label: label || "Other", date: parseContactDate(prop), raw: rawValue(prop) };
  });
}

export function contactDates(comp: ICAL.Component): LabeledDate[] {
  const ret: LabeledDate[] = [];
  const add = (propName: string, label: string) => {
    for (const prop of comp.getAllProperties(propName)) {
      ret.push({ label, date: parseContactDate(prop), raw: rawValue(prop) });
    }
  };
  add("bday", "Birthday");
  for (const name of anniversaryProps) {
    add(name, "Anniversary");
  }
  ret.push(...customDates(comp));
  return ret.filter((x) => x.date || x.raw.trim() !== "");
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import ICAL from "ical.js";
import * as zones from "./data/zones.json";
import moment from "moment";
import * as uuid from "uuid";

export const PRODID = "-//iCal.js EteSync iOS";

export interface PimType {
  uid: string;
  collectionUid?: string;
  itemUid?: string;
  toIcal(): string;
  clone(): PimType;
  lastModified: ICAL.Time | undefined;
  parseErrors?: string[];
}

export function timezoneLoadFromName(timezone: string | null) {
  if (!timezone) {
    return null;
  }

  const allZones: Record<string, { ics: string[] }> = zones.zones;
  const aliases: Record<string, { aliasTo: string }> = zones.aliases;
  let zone = allZones[timezone];
  if (!zone && aliases[timezone]) {
    zone = allZones[aliases[timezone].aliasTo];
  }

  if (!zone) {
    return null;
  }

  if (ICAL.TimezoneService.has(timezone)) {
    return ICAL.TimezoneService.get(timezone);
  }

  const component = new ICAL.Component("vtimezone");
  zone.ics.forEach((zonePart: string) => {
    component.addSubcomponent(new ICAL.Component(ICAL.parse(zonePart) as unknown[]));
  });
  component.addPropertyWithValue("tzid", timezone);

  const retZone = new ICAL.Timezone({
    component,
    tzid: timezone,
  });

  ICAL.TimezoneService.register(retZone, timezone);

  return retZone;
}

function setTimeProperty(component: ICAL.Component, name: string, time: ICAL.Time) {
  const prop = component.updatePropertyWithValue(name, time);
  if (time.isDate || time.zone === ICAL.Timezone.localTimezone || time.zone === ICAL.Timezone.utcTimezone) {
    prop.removeParameter("tzid");
  } else {
    prop.setParameter("tzid", time.zone.tzid);
  }
}

const DECORATED_VALUE_TYPES = new Set(["date", "date-time", "duration", "period", "recur", "utc-offset", "time"]);

// ical.js only parses typed values lazily, so a malformed one throws whenever it's first read. Drop such properties
// up front so a single bad value doesn't break every view that touches the item.
function removeInvalidProperties(comp: ICAL.Component, errors: string[]) {
  for (const prop of [...comp.getAllProperties()]) {
    if (!DECORATED_VALUE_TYPES.has(prop.type)) {
      continue;
    }
    try {
      prop.getValues();
    } catch (e) {
      errors.push(`ignored invalid ${prop.name.toUpperCase()} (${e instanceof Error ? e.message : e})`);
      comp.removeProperty(prop);
    }
  }
  for (const sub of comp.getAllSubcomponents()) {
    removeInvalidProperties(sub, errors);
  }
}

function sanitizeCalendar(comp: ICAL.Component) {
  const errors: string[] = [];
  for (const sub of comp.getAllSubcomponents()) {
    if (sub.name !== "vtimezone") {
      removeInvalidProperties(sub, errors);
    }
  }
  return errors;
}

// ical.js registers UTC (and its aliases) without a VTIMEZONE component, which makes updateTimezones() crash on a
// TZID=UTC parameter, so write those as plain UTC times instead.
function normalizeUtcTzids(comp: ICAL.Component) {
  for (const prop of comp.getAllProperties()) {
    const tzid = prop.getParameter("tzid");
    if (typeof tzid === "string" && ICAL.TimezoneService.get(tzid) === ICAL.Timezone.utcTimezone) {
      const values = prop.getValues();
      prop.removeParameter("tzid");
      if (prop.isMultiValue) {
        prop.setValues(values);
      } else {
        prop.setValue(values[0]);
      }
    }
  }
  for (const sub of comp.getAllSubcomponents()) {
    normalizeUtcTzids(sub);
  }
}

function assertValidDates(comp: ICAL.Component) {
  for (const prop of comp.getAllProperties()) {
    if (prop.type !== "date" && prop.type !== "date-time") {
      continue;
    }
    let valid: boolean;
    try {
      valid = prop
        .getValues()
        .every((value) =>
          [value.year, value.month, value.day, value.hour, value.minute, value.second].every(Number.isFinite)
        );
    } catch {
      valid = false;
    }
    if (!valid) {
      throw new Error(`Invalid ${prop.name.toUpperCase()} value`);
    }
  }
  for (const sub of comp.getAllSubcomponents()) {
    assertValidDates(sub);
  }
}

export function parseString(content: string) {
  // ical.js keeps vCard property groups (pairing e.g. item1.X-ABDATE with item1.X-ABLabel), but iCalendar has no
  // groups, so strip them there rather than fail to parse.
  if (/^\s*BEGIN:VCARD/i.test(content)) {
    // ical.js parses a vCard as version 3 unless VERSION:4.0 is the first property, and older versions of this app
    // saved PRODID first.
    const version = /^VERSION:4\.0\r?\n/im.exec(content);
    if (version) {
      content = content.replace(version[0], "").replace(/^(\s*BEGIN:VCARD\r?\n)/i, `$1${version[0]}`);
    }
  } else {
    content = content.replace(/^[a-zA-Z0-9]*\./gm, "");
  }
  return new ICAL.Component(ICAL.parse(content) as unknown[]);
}

export class EventType extends ICAL.Event implements PimType {
  public collectionUid?: string;
  public itemUid?: string;

  public static isEvent(comp: ICAL.Component) {
    return !!comp.getFirstSubcomponent("vevent");
  }

  public static fromVCalendar(comp: ICAL.Component) {
    const errors = sanitizeCalendar(comp);
    const event = new EventType(comp.getFirstSubcomponent("vevent") ?? undefined);
    event.recoverStartDate(errors);
    // FIXME: we need to clone it so it loads the correct timezone and applies it
    timezoneLoadFromName(event.timezone);
    const ret = event.clone();
    ret.parseErrors = errors;
    return ret;
  }

  public static parse(content: string) {
    return EventType.fromVCalendar(parseString(content));
  }

  public collectionColor: string;
  public parseErrors?: string[];

  get timezone(): string | null {
    const time = (this.startDate ?? this.component.getFirstPropertyValue("dtend")) as
      | (ICAL.Time & { timezone?: string })
      | null;
    return time?.timezone ?? null;
  }

  private recoverStartDate(errors: string[]) {
    if (this.startDate) {
      return;
    }
    const end = this.component.getFirstPropertyValue("dtend") as ICAL.Time | null;
    if (end) {
      const start = end.clone();
      if (start.isDate) {
        start.adjust(-1, 0, 0, 0);
      }
      this.startDate = start;
      errors.push("missing DTSTART, assumed it from DTEND");
    } else {
      errors.push("missing a start date");
    }
  }

  get title() {
    return this.summary;
  }

  set title(title: string) {
    this.summary = title;
  }

  get start() {
    return this.startDate.toJSDate();
  }

  get end() {
    return this.endDate.toJSDate();
  }

  get allDay() {
    return this.startDate.isDate;
  }

  get desc() {
    return this.description;
  }

  get lastModified() {
    return (this.component.getFirstPropertyValue("last-modified") as ICAL.Time | null) ?? undefined;
  }

  set lastModified(time: ICAL.Time | undefined) {
    if (!time) {
      this.component.removeAllProperties("last-modified");
      return;
    }
    this.component.updatePropertyWithValue("last-modified", time);
  }

  get rrule() {
    return this.component.getFirstPropertyValue("rrule") as ICAL.Recur;
  }

  set rrule(rule: ICAL.Recur) {
    this.component.updatePropertyWithValue("rrule", rule);
  }

  public toIcal() {
    const comp = new ICAL.Component(["vcalendar", [], []]);
    comp.updatePropertyWithValue("prodid", PRODID);
    comp.updatePropertyWithValue("version", "2.0");

    comp.addSubcomponent(this.component);
    assertValidDates(this.component);
    normalizeUtcTzids(this.component);
    ICAL.helpers.updateTimezones(comp);
    return comp.toString();
  }

  public clone() {
    const ret = new EventType(ICAL.Component.fromString(this.component.toString()));
    ret.collectionColor = this.collectionColor;
    ret.collectionUid = this.collectionUid;
    ret.itemUid = this.itemUid;
    return ret;
  }
}

export enum TaskStatusType {
  NeedsAction = "NEEDS-ACTION",
  Completed = "COMPLETED",
  InProcess = "IN-PROCESS",
  Cancelled = "CANCELLED",
}

export enum TaskPriorityType {
  Undefined = 0,
  High = 1,
  Medium = 5,
  Low = 9,
}

export let TaskTags = ["Work", "Home"];

export function setTaskTags(tags: string[]) {
  TaskTags = tags;
}

export class TaskType extends EventType {
  public collectionUid?: string;
  public itemUid?: string;

  public static fromVCalendar(comp: ICAL.Component) {
    const errors = sanitizeCalendar(comp);
    const task = new TaskType(comp.getFirstSubcomponent("vtodo"));
    // FIXME: we need to clone it so it loads the correct timezone and applies it
    timezoneLoadFromName(task.timezone);
    const ret = task.clone();
    ret.parseErrors = errors;
    return ret;
  }

  public static parse(content: string) {
    return TaskType.fromVCalendar(parseString(content));
  }

  public collectionColor: string;

  constructor(comp?: ICAL.Component | null) {
    super(comp ? comp : new ICAL.Component("vtodo"));
  }

  get finished() {
    return this.status === TaskStatusType.Completed || this.status === TaskStatusType.Cancelled;
  }

  set status(status: TaskStatusType) {
    this.component.updatePropertyWithValue("status", status);
  }

  get status(): TaskStatusType {
    return this.component.getFirstPropertyValue("status") as TaskStatusType;
  }

  set priority(priority: TaskPriorityType) {
    this.component.updatePropertyWithValue("priority", priority);
  }

  get priority() {
    return this.component.getFirstPropertyValue("priority") as unknown as TaskPriorityType;
  }

  set tags(tags: string[]) {
    const property = this.component.getFirstProperty("categories");
    const empty = tags.length === 0;
    if (property) {
      if (empty) {
        this.component.removeAllProperties("categories");
      } else {
        property.setValues(tags);
      }
    } else if (!empty) {
      const newProp = new ICAL.Property("categories", this.component);
      newProp.setValues(tags);
      this.component.addProperty(newProp);
    }
  }

  get tags() {
    return (
      this.component
        .getFirstProperty("categories")
        ?.getValues()
        ?.filter((x) => x !== "") ?? []
    );
  }

  set dueDate(date: ICAL.Time | undefined) {
    if (date) {
      setTimeProperty(this.component, "due", date);
    } else {
      this.component.removeAllProperties("due");
    }
  }

  get dueDate() {
    return (this.component.getFirstPropertyValue("due") as ICAL.Time | null) ?? undefined;
  }

  set completionDate(date: ICAL.Time | undefined) {
    if (date) {
      this.component.updatePropertyWithValue("completed", date);
    } else {
      this.component.removeAllProperties("completed");
    }
  }

  get completionDate() {
    return (this.component.getFirstPropertyValue("completed") as ICAL.Time | null) ?? undefined;
  }

  set relatedTo(parentUid: string | undefined) {
    if (parentUid !== undefined) {
      this.component.updatePropertyWithValue("related-to", parentUid);
    } else {
      this.component.removeAllProperties("related-to");
    }
  }

  get relatedTo(): string | undefined {
    return (this.component.getFirstPropertyValue("related-to") as string | null) ?? undefined;
  }

  get endDate() {
    // XXX: A hack to override this as it shouldn't be used
    return undefined as any;
  }

  get allDay() {
    return !!(this.startDate?.isDate || this.dueDate?.isDate);
  }

  get dueToday() {
    return this.dueDate && moment(this.dueDate.toJSDate()).isSameOrBefore(moment(), "day");
  }

  get overdue() {
    if (!this.dueDate) {
      return false;
    }

    const dueDate = moment(this.dueDate.toJSDate());
    const now = moment();
    return this.dueDate.isDate ? dueDate.isBefore(now, "day") : dueDate.isBefore(now);
  }

  get hidden() {
    if (!this.startDate) {
      return false;
    }

    const startDate = moment(this.startDate.toJSDate());
    const now = moment();
    return startDate.isAfter(now);
  }

  public clone() {
    const ret = new TaskType(ICAL.Component.fromString(this.component.toString()));
    ret.collectionColor = this.collectionColor;
    return ret;
  }

  public getNextOccurence(): TaskType | null {
    if (!this.isRecurring()) {
      return null;
    }

    const rrule = this.rrule.clone();

    if (rrule.count && rrule.count <= 1) {
      return null; // end of reccurence
    }

    rrule.count = null; // clear count so we can iterate as many times as needed
    const recur = rrule.iterator(this.startDate ?? this.dueDate);
    let nextRecurrence = recur.next();
    while ((nextRecurrence = recur.next())) {
      if (nextRecurrence.compare(ICAL.Time.now()) > 0) {
        break;
      }
    }

    if (!nextRecurrence) {
      return null; // end of reccurence
    }

    const nextStartDate = this.startDate ? nextRecurrence : undefined;
    const nextDueDate = this.dueDate ? nextRecurrence : undefined;
    if (nextStartDate && nextDueDate) {
      const offset = this.dueDate!.subtractDateTz(this.startDate);
      nextDueDate.addDuration(offset);
    }

    const nextTask = this.clone();
    nextTask.uid = uuid.v4();
    if (nextStartDate) {
      nextTask.startDate = nextStartDate;
    }
    if (nextDueDate) {
      nextTask.dueDate = nextDueDate;
    }

    if (this.rrule.count) {
      rrule.count = this.rrule.count - 1;
      nextTask.rrule = rrule;
    }

    nextTask.status = TaskStatusType.NeedsAction;
    nextTask.lastModified = ICAL.Time.now();

    return nextTask;
  }
}

export class ContactType implements PimType {
  public comp: ICAL.Component;
  public collectionUid?: string;
  public itemUid?: string;

  public static parse(content: string) {
    return new ContactType(parseString(content));
  }

  constructor(comp: ICAL.Component) {
    this.comp = comp;
  }

  public toIcal() {
    return this.comp.toString();
  }

  public clone() {
    return new ContactType(ICAL.Component.fromString(this.comp.toString()));
  }

  get uid() {
    return this.comp.getFirstPropertyValue("uid") as string;
  }

  set uid(uid: string) {
    this.comp.updatePropertyWithValue("uid", uid);
  }

  get fn() {
    return (this.comp.getFirstPropertyValue("fn") as string | null) ?? "";
  }

  get n() {
    return this.comp.getFirstPropertyValue("n") as string[] | null;
  }

  get bday() {
    return this.comp.getFirstPropertyValue("bday") as ICAL.VCardTime | null;
  }

  get lastModified() {
    return (this.comp.getFirstPropertyValue("rev") as ICAL.Time | null) ?? undefined;
  }

  get group() {
    const kind = this.comp.getFirstPropertyValue("kind") as string;
    return ["group", "organization"].includes(kind);
  }

  get members() {
    return this.comp
      .getAllProperties("member")
      .map((prop) => (prop.getFirstValue() as string).replace("urn:uuid:", ""));
  }
}

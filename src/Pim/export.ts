// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import ICAL from "ical.js";
import { strToU8, zipSync } from "fflate";
import * as Etebase from "etebase";

import { PRODID } from "../pim-types";

export const exportFormats: Record<string, { extension: string; mime: string; formatName: string }> = {
  "etebase.vcard": { extension: "vcf", mime: "text/vcard", formatName: "vCard" },
  "etebase.vevent": { extension: "ics", mime: "text/calendar", formatName: "iCalendar" },
  "etebase.vtodo": { extension: "ics", mime: "text/calendar", formatName: "iCalendar" },
};

function crlf(content: string) {
  return `${content.replace(/\r?\n/g, "\r\n").trimEnd()}\r\n`;
}

export function vcardContent(contents: string[]) {
  return contents.map(crlf).join("");
}

/** Merges the items' calendars into one, keeping a single VTIMEZONE per TZID. */
export function icalContent(contents: string[]) {
  const subcomponents: unknown[] = [];
  const timezones = new Set<string>();
  let failed = 0;

  for (const content of contents) {
    let comp: ICAL.Component;
    try {
      comp = new ICAL.Component(ICAL.parse(content) as unknown[]);
    } catch {
      failed++;
      continue;
    }
    for (const sub of comp.name === "vcalendar" ? comp.getAllSubcomponents() : [comp]) {
      if (sub.name === "vtimezone") {
        const tzid = sub.getFirstPropertyValue("tzid") as string | null;
        if (!tzid || timezones.has(tzid)) {
          continue;
        }
        timezones.add(tzid);
      }
      subcomponents.push(sub.toJSON());
    }
  }

  // Built from the jCal in one go: ical.js loses components when they're moved between parents one by one.
  const calendar = new ICAL.Component(["vcalendar", [], subcomponents]);
  calendar.addPropertyWithValue("version", "2.0");
  calendar.addPropertyWithValue("prodid", PRODID);
  return { content: crlf(calendar.toString()), failed };
}

export function exportFilename(name: string, extension: string, fallback = "export") {
  const safe = name
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${safe || fallback}.${extension}`;
}

export function downloadText(content: string, filename: string, mime: string) {
  downloadBlob(new Blob([content], { type: `${mime};charset=utf-8` }), filename);
}

/**
 * A collection's items as they are stored, rather than as the app parsed them, so nothing the app doesn't understand
 * is lost.
 */
export async function collectionFile(collectionType: string, name: string, items: Iterable<Etebase.Item> | undefined) {
  const format = exportFormats[collectionType];
  if (!format) {
    throw new Error(`Exporting ${collectionType} collections isn't supported`);
  }
  const contents: string[] = [];
  for (const item of items ?? []) {
    if (!item.isDeleted) {
      contents.push(await item.getContent(Etebase.OutputFormat.String));
    }
  }

  let content: string;
  let failed = 0;
  if (format.extension === "vcf") {
    content = vcardContent(contents);
  } else {
    ({ content, failed } = icalContent(contents));
  }
  return {
    content,
    filename: exportFilename(name, format.extension),
    mime: format.mime,
    exported: contents.length - failed,
    failed,
  };
}

export async function downloadCollection(
  collectionType: string,
  name: string,
  items: Iterable<Etebase.Item> | undefined
) {
  const file = await collectionFile(collectionType, name, items);
  downloadText(file.content, file.filename, file.mime);
  return { exported: file.exported, failed: file.failed };
}

export interface ZipEntry {
  folder: string;
  filename: string;
  content: string;
}

/** Zips the files, renaming ones that would clash inside a folder. */
export function zipFiles(entries: ZipEntry[]) {
  const files: Record<string, Uint8Array> = {};
  for (const entry of entries) {
    const dot = entry.filename.lastIndexOf(".");
    const base = entry.filename.slice(0, dot);
    const extension = entry.filename.slice(dot);
    let path = `${entry.folder}/${entry.filename}`;
    for (let i = 2; path in files; i++) {
      path = `${entry.folder}/${base} (${i})${extension}`;
    }
    files[path] = strToU8(entry.content);
  }
  return zipSync(files);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

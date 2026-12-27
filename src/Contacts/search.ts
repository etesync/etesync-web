// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type { ContactType } from "../pim-types";

export type SearchField = "name" | "email" | "phone" | "organization" | "note";

export interface SearchMatch {
  field: SearchField;
  value: string;
  /** Where the match is in `value`, as [start, end) offsets. */
  range: [number, number];
}

interface Folded {
  text: string;
  /** For each character of `text`, the offsets of the original character it came from. */
  map: [number, number][];
}

function foldText(char: string) {
  return char.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

function foldPhone(char: string) {
  return /[\p{L}\p{N}]/u.test(char) ? char.toLocaleLowerCase() : "";
}

function fold(value: string, foldChar: (char: string) => string): Folded {
  let text = "";
  const map: [number, number][] = [];
  let offset = 0;
  for (const char of value) {
    const folded = foldChar(char);
    text += folded;
    for (let i = 0; i < folded.length; i++) {
      map.push([offset, offset + char.length]);
    }
    offset += char.length;
  }
  return { text, map };
}

function textValues(contact: ContactType, propName: string) {
  return contact.comp
    .getAllProperties(propName)
    .flatMap((prop) => prop.getValues())
    .map((value) =>
      Array.isArray(value)
        ? value
            .flat()
            .filter((x) => x)
            .join(", ")
        : String(value ?? "")
    )
    .filter((x) => x.trim() !== "");
}

interface Field {
  field: SearchField;
  value: string;
  folded: Folded;
  phone: boolean;
}

const index = new WeakMap<ContactType, Field[]>();

function fieldsOf(contact: ContactType) {
  let fields = index.get(contact);
  if (!fields) {
    const text = (field: SearchField, value: string) => ({ field, value, folded: fold(value, foldText), phone: false });
    fields = [
      text("name", contact.fn),
      ...textValues(contact, "email").map((x) => text("email", x)),
      ...textValues(contact, "tel").map((value) => ({
        field: "phone" as const,
        value,
        folded: fold(value, foldPhone),
        phone: true,
      })),
      ...textValues(contact, "org").map((x) => text("organization", x)),
      ...textValues(contact, "note").map((x) => text("note", x)),
    ];
    index.set(contact, fields);
  }
  return fields;
}

export interface Query {
  text: string;
  phone: string;
}

export function parseQuery(query: string): Query | undefined {
  const text = fold(query.trim(), foldText).text;
  if (text === "") {
    return undefined;
  }
  const phone = fold(query, foldPhone).text;
  // Only queries with digits are compared to phone numbers, so a name search doesn't match letters in a number.
  return { text, phone: /\d/.test(phone) ? phone : "" };
}

/** The first field of the contact that matches, by name, email, phone, organization and then note. */
export function matchContact(contact: ContactType, query: Query): SearchMatch | undefined {
  for (const field of fieldsOf(contact)) {
    const needle = field.phone ? query.phone : query.text;
    if (needle === "") {
      continue;
    }
    const start = field.folded.text.indexOf(needle);
    if (start >= 0) {
      const map = field.folded.map;
      return { field: field.field, value: field.value, range: [map[start][0], map[start + needle.length - 1][1]] };
    }
  }
  return undefined;
}

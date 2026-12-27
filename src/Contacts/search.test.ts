// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest";

import { ContactType } from "../pim-types";
import { matchContact, parseQuery } from "./search";

const contact = ContactType.parse(
  [
    "BEGIN:VCARD",
    "VERSION:4.0",
    "UID:a",
    "FN:Zoë Müller",
    "TEL;TYPE=cell:+1 (555) 123-4567",
    "EMAIL:zoe@example.com",
    "ORG:Initech;Accounting",
    "NOTE:Met at the climbing gym",
    "END:VCARD",
  ].join("\r\n")
);

function match(query: string) {
  return matchContact(contact, parseQuery(query)!);
}

describe("matchContact", () => {
  it("matches names ignoring case and accents", () => {
    expect(match("zoe mu")).toEqual({ field: "name", value: "Zoë Müller", range: [0, 6] });
  });

  it("matches phone numbers ignoring punctuation", () => {
    expect(match("5551234")).toEqual({ field: "phone", value: "+1 (555) 123-4567", range: [4, 14] });
    expect(match("555-123-45")).toMatchObject({ field: "phone", range: [4, 15] });
    expect(match("(555) 123")).toMatchObject({ field: "phone" });
  });

  it("matches emails, organizations and notes", () => {
    expect(match("@example")).toEqual({ field: "email", value: "zoe@example.com", range: [3, 11] });
    expect(match("accounting")).toEqual({ field: "organization", value: "Initech, Accounting", range: [9, 19] });
    expect(match("CLIMBING")).toEqual({ field: "note", value: "Met at the climbing gym", range: [11, 19] });
  });

  it("doesn't match letters against phone numbers", () => {
    expect(match("xyz")).toBeUndefined();
    expect(match("999")).toBeUndefined();
  });

  it("ignores empty queries", () => {
    expect(parseQuery("   ")).toBeUndefined();
  });
});

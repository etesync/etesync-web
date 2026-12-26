// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { ContactType } from "../pim-types";
import { contactDates, parseContactDate, setContactDate } from "./dates";

function card(version: string, ...lines: string[]) {
  return ContactType.parse(["BEGIN:VCARD", `VERSION:${version}`, "FN:Test", ...lines, "END:VCARD"].join("\r\n"));
}

function date(version: string, line: string) {
  const comp = card(version, line).comp;
  return parseContactDate(comp.getAllProperties().find((x) => !["version", "fn"].includes(x.name))!);
}

it("parses full and year-less dates in both vCard versions", () => {
  for (const version of ["3.0", "4.0"]) {
    expect(date(version, "BDAY:19900115")).toEqual({ year: 1990, month: 1, day: 15 });
    expect(date(version, "BDAY:1990-01-15")).toEqual({ year: 1990, month: 1, day: 15 });
    expect(date(version, "BDAY:--0412")).toEqual({ month: 4, day: 12 });
    expect(date(version, "ANNIVERSARY:--04-12")).toEqual({ month: 4, day: 12 });
    expect(date(version, "X-ANNIVERSARY:2001-02-03")).toEqual({ year: 2001, month: 2, day: 3 });
    expect(date(version, "BDAY;X-APPLE-OMIT-YEAR=1604:1604-03-15")).toEqual({ month: 3, day: 15 });
    expect(date(version, "BDAY;VALUE=text:circa 1800")).toBeUndefined();
    expect(date(version, "BDAY:19901345")).toBeUndefined();
  }
});

it("pairs Apple custom dates with their labels", () => {
  const comp = card(
    "3.0",
    "item2.X-ABLabel:Wedding",
    "item1.X-ABDATE;type=pref:2010-06-01",
    "item1.X-ABLabel:_$!<Anniversary>!$_",
    "item2.X-ABDATE;X-APPLE-OMIT-YEAR=1604:1604-03-04",
    "item3.URL:https://example.com",
    "item3.X-ABLabel:_$!<HomePage>!$_",
    "X-ABDATE:2020-01-01"
  ).comp;
  expect(contactDates(comp)).toEqual([
    { label: "Anniversary", date: { year: 2010, month: 6, day: 1 }, raw: "2010-06-01" },
    { label: "Wedding", date: { month: 3, day: 4 }, raw: "1604-03-04" },
    { label: "Other", date: { year: 2020, month: 1, day: 1 }, raw: "2020-01-01" },
  ]);
});

it("writes dates valid for the contact's version", () => {
  const v4 = card("4.0", "ANNIVERSARY:20000101", "X-ANNIVERSARY:2000-01-01").comp;
  setContactDate(v4, ["bday"], { month: 2, day: 29 });
  setContactDate(v4, ["anniversary", "x-anniversary"], { year: 2001, month: 2, day: 3 });
  expect(v4.toString()).toContain("\r\nBDAY:--0229\r\n");
  expect(v4.toString()).toContain("\r\nANNIVERSARY:20010203\r\n");
  expect(v4.toString()).not.toContain("X-ANNIVERSARY");

  const v3 = card("3.0", "BDAY:1990-01-15").comp;
  setContactDate(v3, ["bday"], { month: 2, day: 29 });
  setContactDate(v3, ["anniversary", "x-anniversary"], { year: 2001, month: 2, day: 3 });
  expect(v3.toString()).toMatch(/\r\nBDAY;X-APPLE-OMIT-YEAR=1604;VALUE=DATE:16040229\r\n/);
  expect(v3.toString()).toContain("\r\nX-ANNIVERSARY:2001-02-03\r\n");
  expect(v3.toString()).not.toMatch(/^ANNIVERSARY/m);

  setContactDate(v3, ["bday"], undefined);
  expect(v3.toString()).not.toContain("BDAY");
});

it("parses vCard 4 contacts whose VERSION isn't the first property as vCard 4", () => {
  const contact = ContactType.parse("BEGIN:VCARD\r\nPRODID:-//x\r\nVERSION:4.0\r\nFN:A\r\nTEL:+1\r\nEND:VCARD");
  expect(contact.comp.getAllProperties()[0].name).toBe("version");
  expect(contact.comp.toString()).toContain("\r\nTEL:+1\r\n");
  expect(contact.comp.getFirstProperty("tel")!.type).toBe("uri");
});

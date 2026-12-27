// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest";

import { ContactType } from "../pim-types";
import { upcomingDates } from "./birthdays";

function contact(fn: string, ...lines: string[]) {
  return ContactType.parse(["BEGIN:VCARD", "VERSION:4.0", `UID:${fn}`, `FN:${fn}`, ...lines, "END:VCARD"].join("\r\n"));
}

function summary(today: Date, contacts: ContactType[]) {
  return upcomingDates(contacts, today).map((x) => [x.contact.fn, x.label, x.days, x.years]);
}

describe("upcomingDates", () => {
  it("lists birthdays and anniversaries in the next 30 days, soonest first", () => {
    const today = new Date(2026, 11, 26);
    expect(
      summary(today, [
        contact("Later", "BDAY:19900125"),
        contact("Today", "BDAY:19900101", "ANNIVERSARY:20161226"),
        contact("Yearless", "BDAY:--1231"),
        contact("Past", "BDAY:19901225"),
        contact("Too far", "BDAY:19900126"),
        contact("Group", "KIND:group", "BDAY:19901227"),
      ])
    ).toEqual([
      ["Today", "Anniversary", 0, 10],
      ["Yearless", "Birthday", 5, undefined],
      ["Today", "Birthday", 6, 37],
      ["Later", "Birthday", 30, 37],
    ]);
  });

  it("celebrates February 29 on the 28th in other years", () => {
    const result = upcomingDates([contact("Leap", "BDAY:20000229")], new Date(2027, 1, 20));
    expect(result).toHaveLength(1);
    expect(result[0].next).toEqual(new Date(2027, 1, 28));
    expect(result[0].years).toBe(27);
    expect(upcomingDates([contact("Leap", "BDAY:--0229")], new Date(2028, 1, 20))[0].next).toEqual(
      new Date(2028, 1, 29)
    );
  });

  it("reads vCard 3 year-less dates", () => {
    const ios = ContactType.parse(
      ["BEGIN:VCARD", "VERSION:3.0", "UID:i", "FN:Ivy", "BDAY;X-APPLE-OMIT-YEAR=1604:1604-01-02", "END:VCARD"].join(
        "\r\n"
      )
    );
    expect(summary(new Date(2026, 11, 26), [ios])).toEqual([["Ivy", "Birthday", 7, undefined]]);
  });
});

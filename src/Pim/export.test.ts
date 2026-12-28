import { describe, expect, it } from "vitest";

import { exportFilename, icalContent, vcardContent } from "./export";

const tz = (tzid: string) => [
  "BEGIN:VTIMEZONE",
  `TZID:${tzid}`,
  "BEGIN:STANDARD",
  "DTSTART:19700101T000000",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0100",
  "END:STANDARD",
  "END:VTIMEZONE",
];

const cal = (...lines: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:x", ...lines, "END:VCALENDAR"].join("\n");

const event = (uid: string, tzid: string) => [
  "BEGIN:VEVENT",
  `UID:${uid}`,
  `DTSTART;TZID=${tzid}:20260101T090000`,
  "END:VEVENT",
];

describe("icalContent", () => {
  it("merges items into one calendar with one VTIMEZONE per TZID", () => {
    const { content, failed } = icalContent([
      cal(...tz("Europe/Berlin"), ...event("a", "Europe/Berlin")),
      cal(...tz("Europe/Berlin"), ...event("b", "Europe/Berlin")),
      cal(...tz("Asia/Tokyo"), ...event("c", "Asia/Tokyo")),
    ]);
    expect(failed).toBe(0);
    const lines = content.split("\r\n");
    expect(lines.filter((x) => x === "BEGIN:VCALENDAR")).toHaveLength(1);
    expect(lines.filter((x) => x === "BEGIN:VEVENT")).toHaveLength(3);
    expect(lines.filter((x) => x.startsWith("TZID:"))).toEqual(["TZID:Europe/Berlin", "TZID:Asia/Tokyo"]);
    expect(content.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("skips and counts items that can't be parsed", () => {
    const { content, failed } = icalContent(["not a calendar", cal(...event("a", "UTC"))]);
    expect(failed).toBe(1);
    expect(content).toContain("UID:a\r\n");
  });
});

describe("vcardContent", () => {
  it("joins cards with CRLF line endings", () => {
    expect(vcardContent(["BEGIN:VCARD\nFN:A\nEND:VCARD\n", "BEGIN:VCARD\r\nFN:B\r\nEND:VCARD"])).toBe(
      "BEGIN:VCARD\r\nFN:A\r\nEND:VCARD\r\nBEGIN:VCARD\r\nFN:B\r\nEND:VCARD\r\n"
    );
  });
});

describe("exportFilename", () => {
  it("drops characters that aren't allowed in file names", () => {
    expect(exportFilename('Work: "Q1"/plans', "ics")).toBe("Work Q1 plans.ics");
    expect(exportFilename("///", "ics", "calendar")).toBe("calendar.ics");
  });
});

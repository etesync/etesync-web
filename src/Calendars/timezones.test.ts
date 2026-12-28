// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest";

import { formatOffsetDiff, isValidZone, wallClock, zoneAbbreviation, zoneCity, zoneOffset } from "./timezones";

describe("zoneOffset", () => {
  it("follows DST changes", () => {
    expect(zoneOffset("America/New_York", new Date("2026-03-08T06:59:00Z"))).toBe(-300);
    expect(zoneOffset("America/New_York", new Date("2026-03-08T07:00:00Z"))).toBe(-240);
  });

  it("handles half and three quarter hour zones", () => {
    expect(zoneOffset("Asia/Kolkata", new Date("2026-03-11T09:00:00.500Z"))).toBe(330);
    expect(zoneOffset("Asia/Kathmandu", new Date("2026-03-11T09:00:00Z"))).toBe(345);
  });
});

describe("wallClock", () => {
  it("shows the zone's wall time", () => {
    const wall = wallClock("Asia/Kolkata", new Date("2026-03-11T20:00:00Z"));
    expect([wall.getDate(), wall.getHours(), wall.getMinutes()]).toEqual([12, 1, 30]);
  });
});

describe("formatOffsetDiff", () => {
  it("formats hours and minutes", () => {
    expect(formatOffsetDiff(360)).toBe("+6h");
    expect(formatOffsetDiff(-330)).toBe("\u22125h 30m");
    expect(formatOffsetDiff(45)).toBe("+45m");
    expect(formatOffsetDiff(0)).toBe("Same time");
  });
});

describe("zone names", () => {
  it("shows a city and an abbreviation", () => {
    expect(zoneCity("America/New_York")).toBe("New York");
    expect(zoneAbbreviation("America/New_York", new Date("2026-01-10T12:00:00Z"))).toBe("EST");
    expect(zoneAbbreviation("Asia/Kolkata", new Date("2026-01-10T12:00:00Z"))).toBe("GMT+5:30");
  });

  it("rejects unknown zones", () => {
    expect(isValidZone("Mars/Olympus_Mons")).toBe(false);
    expect(isValidZone("Europe/Berlin")).toBe(true);
  });
});

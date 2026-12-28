// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { formatTime, localZone, zoneAbbreviation, zoneOffset } from "./timezones";

interface GutterZones {
  zones: string[];
  /** Every label uses the offsets at this instant, even for days on the other side of a DST change. */
  now: Date;
}

export const GutterZonesContext = React.createContext<GutterZones | null>(null);

const MINUTES_PER_DAY = 24 * 60;

function shiftedTime(time: Date, minutes: number) {
  const total =
    (((time.getHours() * 60 + time.getMinutes() + minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return new Date(2000, 0, 1, Math.floor(total / 60), total % 60);
}

interface SlotMetrics {
  groups: Date[][];
}

function ZoneColumn(props: { zone: string; now: Date; groups: Date[][] }) {
  const { zone, now } = props;
  const diff = zoneOffset(zone, now) - zoneOffset(localZone(), now);
  return (
    <div className="rbc-time-column etesync-zone-column" data-zone={zone}>
      {props.groups.map((group, idx) => (
        <div key={idx} className="rbc-timeslot-group">
          {group.map((value, slotIdx) => (
            <div key={slotIdx} className="rbc-time-slot">
              {slotIdx === 0 && <span className="rbc-label">{formatTime(shiftedTime(value, diff))}</span>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ZoneGutterWrapper(props: { slotMetrics: SlotMetrics; children: React.ReactElement }) {
  const ctx = React.useContext(GutterZonesContext);
  const gutter = props.children as React.ReactElement<{ className?: string; children?: React.ReactNode }>;
  if (!ctx || ctx.zones.length === 0) {
    return gutter;
  }
  // RBC measures this element to size the header gutter, so the extra columns go inside it.
  return React.cloneElement(gutter, {
    className: `${gutter.props.className} etesync-multi-gutter`,
    children: (
      <>
        {ctx.zones.map((zone) => (
          <ZoneColumn key={zone} zone={zone} now={ctx.now} groups={props.slotMetrics.groups} />
        ))}
        <div className="rbc-time-column etesync-primary-column">{gutter.props.children}</div>
      </>
    ),
  });
}

export function ZoneGutterHeader() {
  const ctx = React.useContext(GutterZonesContext);
  if (!ctx || ctx.zones.length === 0) {
    return null;
  }
  return (
    <div className="etesync-gutter-header">
      {[...ctx.zones, localZone()].map((zone, idx) => (
        <span
          key={zone}
          className={idx === ctx.zones.length ? "etesync-primary-column" : "etesync-zone-column"}
          title={zone.replace(/_/g, " ")}
          data-zone={zone}
        >
          {zoneAbbreviation(zone, ctx.now)}
        </span>
      ))}
    </div>
  );
}

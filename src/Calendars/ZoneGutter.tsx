// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { formatTime, localZone, wallClock, zoneAbbreviation } from "./timezones";

interface GutterZones {
  zones: string[];
  /** The day whose offsets the labels show, as the visible days can straddle a DST change. */
  day: Date;
}

export const GutterZonesContext = React.createContext<GutterZones | null>(null);

function instantOn(day: Date, time: Date) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes());
}

interface SlotMetrics {
  groups: Date[][];
}

function ZoneColumn(props: { zone: string; day: Date; groups: Date[][] }) {
  const { zone, day } = props;
  return (
    <div className="rbc-time-column etesync-zone-column" data-zone={zone}>
      {props.groups.map((group, idx) => (
        <div key={idx} className="rbc-timeslot-group">
          {group.map((value, slotIdx) => (
            <div key={slotIdx} className="rbc-time-slot">
              {slotIdx === 0 && <span className="rbc-label">{formatTime(wallClock(zone, instantOn(day, value)))}</span>}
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
          <ZoneColumn key={zone} zone={zone} day={ctx.day} groups={props.slotMetrics.groups} />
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
  const noon = new Date(ctx.day.getFullYear(), ctx.day.getMonth(), ctx.day.getDate(), 12);
  return (
    <div className="etesync-gutter-header">
      {[...ctx.zones, localZone()].map((zone, idx) => (
        <span
          key={zone}
          className={idx === ctx.zones.length ? "etesync-primary-column" : "etesync-zone-column"}
          title={zone.replace(/_/g, " ")}
          data-zone={zone}
        >
          {zoneAbbreviation(zone, noon)}
        </span>
      ))}
    </div>
  );
}

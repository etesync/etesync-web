// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import moment from "moment";
import { PlusIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAppDispatch } from "../store";
import { setSettings } from "../store/actions";
import TimezonePicker from "../widgets/TimezonePicker";
import {
  formatOffsetDiff,
  formatTime,
  localZone,
  useExtraZones,
  useNow,
  wallClock,
  zoneAbbreviation,
  zoneCity,
  zoneOffset,
} from "./timezones";

function Clock(props: { zone: string; now: Date; local: boolean; onRemove?: () => void }) {
  const { zone, now } = props;
  const wall = wallClock(zone, now);
  const city = zoneCity(zone);
  let detail: string;
  if (props.local) {
    detail = `Local \u00b7 ${zoneAbbreviation(zone, now)}`;
  } else {
    detail = formatOffsetDiff(zoneOffset(zone, now) - zoneOffset(localZone(), now));
    if (!moment(wall).isSame(wallClock(localZone(), now), "day")) {
      detail += ` \u00b7 ${new Intl.DateTimeFormat(moment.locale(), { month: "short", day: "numeric", timeZone: zone }).format(now)}`;
    }
  }
  return (
    <li className="group flex items-center gap-2 rounded-md px-1 py-1.5 hover:bg-accent/60" aria-label={city}>
      <div className="grid min-w-0 flex-1">
        <span className="truncate text-sm" title={zone.replace(/_/g, " ")}>
          {city}
        </span>
        <span className="truncate text-xs text-muted-foreground" data-testid="timezone-detail">
          {detail}
        </span>
      </div>
      <time className="text-sm font-medium tabular-nums" dateTime={now.toISOString()} data-testid="timezone-time">
        {formatTime(wall)}
      </time>
      {props.onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-my-1 size-7 text-muted-foreground lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
          aria-label={`Remove ${city}`}
          title={`Remove ${city}`}
          onClick={props.onRemove}
        >
          <XIcon />
        </Button>
      ) : (
        <span className="size-7 shrink-0" />
      )}
    </li>
  );
}

export default function TimeZoneClocks(props: { className?: string }) {
  const zones = useExtraZones();
  const dispatch = useAppDispatch();
  const now = useNow();
  const local = localZone();

  function update(newZones: string[]) {
    dispatch(setSettings({ calendarTimezones: newZones }));
  }

  return (
    <div className={cn("flex flex-col gap-1", props.className)}>
      <ul className="flex flex-col gap-0.5" aria-label="Time zones">
        <Clock zone={local} now={now} local />
        {zones.map((zone) => (
          <Clock
            key={zone}
            zone={zone}
            now={now}
            local={false}
            onRemove={() => update(zones.filter((x) => x !== zone))}
          />
        ))}
      </ul>
      <TimezonePicker
        value={null}
        onChange={(zone) => {
          if (zone !== local && !zones.includes(zone)) {
            update([...zones, zone]);
          }
        }}
        trigger={
          <Button type="button" variant="ghost" size="sm" className="justify-start px-1 text-muted-foreground">
            <PlusIcon />
            Add time zone
          </Button>
        }
      />
    </div>
  );
}

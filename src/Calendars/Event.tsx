// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { ClockIcon, MapPinIcon, UsersIcon } from "lucide-react";

import PimItemHeader from "../components/PimItemHeader";

import { formatDateRange, formatOurTimezoneOffset } from "../helpers";

import type { EventType } from "../pim-types";

export default function Event(props: { item?: EventType }) {
  const item = props.item;
  if (item === undefined) {
    throw Error("Event should be defined!");
  }

  const attendees = item.attendees.map(
    (x) =>
      x
        .getFirstValue()
        ?.toString()
        .replace(/^mailto:/i, "") ?? ""
  );

  return (
    <div className="overflow-hidden rounded-lg border">
      <PimItemHeader text={item.summary} backgroundColor={item.collectionColor}>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <ClockIcon className="size-4 shrink-0" aria-hidden />
            <span>{formatDateRange(item.startDate, item.endDate)}</span>
            {item.timezone && <span className="opacity-80">({formatOurTimezoneOffset()})</span>}
          </div>
          {item.location && (
            <div className="flex items-center gap-2">
              <MapPinIcon className="size-4 shrink-0" aria-hidden />
              <span className="break-words">{item.location}</span>
            </div>
          )}
        </div>
      </PimItemHeader>
      {(item.description || attendees.length > 0) && (
        <div className="flex flex-col gap-4 p-4">
          {item.description && <p className="text-sm break-words whitespace-pre-wrap">{item.description}</p>}
          {attendees.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <UsersIcon className="size-4" aria-hidden />
                Attendees
              </h3>
              <ul className="flex flex-wrap gap-2">
                {attendees.map((attendee, idx) => (
                  <li key={idx} className="rounded-full bg-muted px-3 py-1 text-sm break-all">
                    {attendee}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

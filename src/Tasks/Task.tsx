// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { MapPinIcon } from "lucide-react";

import PimItemHeader from "../components/PimItemHeader";

import { formatDate, formatOurTimezoneOffset } from "../helpers";

import type { TaskType } from "../pim-types";

export default function Task(props: { item: TaskType }) {
  const { item } = props;
  const timezone = item.timezone;

  return (
    <div className="overflow-hidden rounded-lg border">
      <PimItemHeader text={item.summary} backgroundColor={item.collectionColor}>
        <div className="flex flex-col gap-1">
          {item.startDate && (
            <div>
              Start: {formatDate(item.startDate)} {timezone && <small>({formatOurTimezoneOffset()})</small>}
            </div>
          )}
          {item.dueDate && (
            <div>
              Due: {formatDate(item.dueDate)} {timezone && <small>({formatOurTimezoneOffset()})</small>}
            </div>
          )}
          {item.location && (
            <div className="flex items-center gap-1">
              <MapPinIcon className="size-4 shrink-0" aria-hidden />
              {item.location}
            </div>
          )}
        </div>
      </PimItemHeader>
      {(item.description || item.attendees.length > 0) && (
        <div className="flex flex-col gap-3 p-4">
          {item.description && <p className="break-words whitespace-pre-wrap">{item.description}</p>}
          {item.attendees.length > 0 && (
            <div className="text-sm text-muted-foreground">
              Attendees: {item.attendees.map((x) => x.getFirstValue()).join(", ")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

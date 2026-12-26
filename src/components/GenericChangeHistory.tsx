// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import moment from "moment";

import type * as Etebase from "etebase";

import { useVirtualizer } from "@tanstack/react-virtual";
import { CircleAlertIcon, PencilIcon, Trash2Icon } from "lucide-react";

import { cn } from "@/lib/utils";
import { TaskType, EventType, ContactType, parseString } from "../pim-types";

export interface CachedItem {
  item: Etebase.Item;
  metadata: Etebase.ItemMetadata;
  content: string;
}

interface PropsType {
  items: CachedItem[];
  onItemClick: (item: CachedItem) => void;
  className?: string;
}

const ROW_HEIGHT = 60;

function describeItem(cacheItem: CachedItem) {
  let comp;
  try {
    comp = parseString(cacheItem.content);
  } catch (_e) {
    return { icon: <CircleAlertIcon className="text-destructive" />, name: "Failed parsing item", time: "Unknown" };
  }

  const icon = cacheItem.item.isDeleted ? (
    <Trash2Icon aria-label="Deleted" className="text-destructive" />
  ) : (
    <PencilIcon aria-label="Changed" className="text-emerald-600" />
  );

  let name;
  try {
    if (comp.name === "vcalendar") {
      if (EventType.isEvent(comp)) {
        name = EventType.fromVCalendar(comp).summary;
      } else {
        name = TaskType.fromVCalendar(comp).summary;
      }
    } else if (comp.name === "vcard") {
      name = new ContactType(comp).fn;
    } else {
      name = "Error processing entry";
    }
  } catch (_e) {
    name = "Error processing entry";
  }

  const time = cacheItem.metadata.mtime ? moment(cacheItem.metadata.mtime).format("llll") : undefined;
  return { icon, name, time };
}

export default function GenericChangeHistory(props: PropsType) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const entriesList = React.useMemo(
    () =>
      [...props.items].sort((a_, b_) => {
        const a = a_.metadata.mtime ?? 0;
        const b = b_.metadata.mtime ?? 0;
        return b - a;
      }),
    [props.items]
  );

  const virtualizer = useVirtualizer({
    count: entriesList.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });

  if (entriesList.length === 0) {
    return (
      <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        No entries found
      </p>
    );
  }

  return (
    <div
      ref={scrollRef}
      className={cn("max-h-[calc(100dvh-18rem)] overflow-y-auto rounded-lg border", props.className)}
    >
      <ul className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((row) => {
          const cacheItem = entriesList[row.index];
          const { icon, name, time } = describeItem(cacheItem);
          return (
            <li
              key={row.key}
              className="absolute top-0 left-0 w-full border-b last:border-b-0"
              style={{ height: row.size, transform: `translateY(${row.start}px)` }}
            >
              <button
                type="button"
                className="flex h-full w-full items-center gap-3 px-4 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
                onClick={() => props.onItemClick(cacheItem)}
              >
                <span className="flex shrink-0 [&_svg]:size-5">{icon}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{name}</span>
                  {time && <span className="truncate text-sm text-muted-foreground">{time}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

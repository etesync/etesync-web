// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

import { cn } from "@/lib/utils";

import { Avatar } from "../widgets/Avatar";
import { getItemNavigationUid } from "../Pim/helpers";
import { photoUrl } from "./photo";

import type { ContactType } from "../pim-types";

const ROW_HEIGHT = 56;

interface PropsType {
  entries: ContactType[];
  onItemClick: (contact: ContactType) => void;
  filter?: (a: ContactType) => boolean;
  selected?: string;
  emptyState?: React.ReactNode;
}

export default function AddressBook(props: PropsType) {
  const { entries, filter, onItemClick, emptyState, selected } = props;
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const sortedEntries = React.useMemo(
    () => [...entries].sort((a, b) => (a.fn ?? "").localeCompare(b.fn ?? "", undefined, { sensitivity: "base" })),
    [entries]
  );
  const visibleEntries = React.useMemo(
    () => (filter ? sortedEntries.filter(filter) : sortedEntries),
    [sortedEntries, filter]
  );

  const virtualizer = useVirtualizer({
    count: visibleEntries.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    getItemKey: (index) => {
      const entry = visibleEntries[index];
      return `${entry.collectionUid}|${entry.itemUid ?? entry.uid}`;
    },
  });

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [filter]);

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto">
      <ul aria-label="Contacts" className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((row) => {
          const entry = visibleEntries[row.index];
          const isSelected = selected === getItemNavigationUid(entry);
          return (
            <li
              key={row.key}
              className="absolute top-0 left-0 w-full"
              style={{ height: row.size, transform: `translateY(${row.start}px)` }}
            >
              <button
                type="button"
                aria-current={isSelected ? "true" : undefined}
                className={cn(
                  "flex h-full w-full items-center gap-3 px-4 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
                  isSelected && "bg-primary/15 hover:bg-primary/20"
                )}
                onClick={() => onItemClick(entry)}
              >
                <Avatar name={entry.fn} seed={entry.uid} src={photoUrl(entry)} />
                <span className="min-w-0 flex-1 truncate">{entry.fn}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {visibleEntries.length === 0 && emptyState}
    </div>
  );
}

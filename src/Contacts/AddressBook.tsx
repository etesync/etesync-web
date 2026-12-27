// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { defaultRangeExtractor, type Range, useVirtualizer } from "@tanstack/react-virtual";

import { cn } from "@/lib/utils";

import { Checkbox } from "@/components/ui/checkbox";

import { Avatar } from "../widgets/Avatar";
import { getItemNavigationUid } from "../Pim/helpers";
import { photoUrl } from "./photo";
import { matchContact, type Query, type SearchField, type SearchMatch } from "./search";

import type { ContactType } from "../pim-types";

const ROW_HEIGHT = 56;
const HEADER_HEIGHT = 32;
const OTHER = "#";
const LATIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** The index letter a name is filed under: its first letter without accents, or # for anything else. */
export function indexLetter(name: string) {
  const first = Array.from(name.trim().normalize("NFD").replace(/\p{M}/gu, ""))[0]?.toLocaleUpperCase();
  return first && /\p{L}/u.test(first) ? first : OTHER;
}

function letterOrder(letter: string) {
  if (letter === OTHER) {
    return 2;
  }
  return LATIN.includes(letter) ? 0 : 1;
}

const fieldLabels: Record<SearchField, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  organization: "Organization",
  note: "Note",
};

function Highlight(props: { match: SearchMatch }) {
  const { value, range } = props.match;
  return (
    <>
      {value.substring(0, range[0])}
      <mark className="rounded-sm bg-primary/35 text-foreground">{value.substring(range[0], range[1])}</mark>
      {value.substring(range[1])}
    </>
  );
}

type Row = { type: "header"; letter: string } | { type: "contact"; entry: ContactType };

interface PropsType {
  entries: ContactType[];
  onItemClick: (contact: ContactType) => void;
  filter?: (a: ContactType) => boolean;
  selected?: string;
  query?: Query;
  emptyState?: React.ReactNode;
  checked?: Set<string>;
  onCheckedChange?: (navigationUids: string[], checked: boolean) => void;
}

export default function AddressBook(props: PropsType) {
  const { entries, filter, onItemClick, emptyState, selected, query, checked, onCheckedChange } = props;
  const checkAnchor = React.useRef<string>(undefined);
  const selecting = !!checked && checked.size > 0;
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const activeHeader = React.useRef(0);

  const sortedEntries = React.useMemo(() => {
    const collator = new Intl.Collator(undefined, { sensitivity: "base" });
    return entries
      .map((entry) => ({ entry, letter: indexLetter(entry.fn ?? "") }))
      .sort(
        (a, b) =>
          letterOrder(a.letter) - letterOrder(b.letter) ||
          collator.compare(a.letter, b.letter) ||
          collator.compare(a.entry.fn ?? "", b.entry.fn ?? "")
      );
  }, [entries]);

  const { rows, headers, contactCount } = React.useMemo(() => {
    const rows: Row[] = [];
    const headers = new Map<string, number>();
    let count = 0;
    for (const { entry, letter } of sortedEntries) {
      if (filter && !filter(entry)) {
        continue;
      }
      if (!headers.has(letter)) {
        headers.set(letter, rows.length);
        rows.push({ type: "header", letter });
      }
      rows.push({ type: "contact", entry });
      count++;
    }
    return { rows, headers, contactCount: count };
  }, [sortedEntries, filter]);

  const headerIndexes = React.useMemo(() => Array.from(headers.values()), [headers]);

  const rangeExtractor = React.useCallback(
    (range: Range) => {
      let active = 0;
      for (const idx of headerIndexes) {
        if (idx > range.startIndex) {
          break;
        }
        active = idx;
      }
      activeHeader.current = active;
      const indexes = new Set([active, ...defaultRangeExtractor(range)]);
      return Array.from(indexes).sort((a, b) => a - b);
    },
    [headerIndexes]
  );

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => (rows[index].type === "header" ? HEADER_HEIGHT : ROW_HEIGHT),
    overscan: 8,
    rangeExtractor,
    getItemKey: (index) => {
      const row = rows[index];
      return row.type === "header" ? `header:${row.letter}` : `${row.entry.collectionUid}|${row.entry.itemUid}`;
    },
  });

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [filter]);

  React.useEffect(() => {
    if (!selected) {
      return;
    }
    const index = rows.findIndex((row) => row.type === "contact" && getItemNavigationUid(row.entry) === selected);
    const shown = virtualizer.getVirtualItems().some((item) => item.index === index && item.index !== 0);
    if (index >= 0 && !shown) {
      virtualizer.scrollToIndex(index, { align: "center" });
    }
  }, [selected]);

  function toggleChecked(entry: ContactType, range: boolean) {
    const id = getItemNavigationUid(entry);
    if (range && checkAnchor.current && checkAnchor.current !== id) {
      const order = rows.flatMap((row) => (row.type === "contact" ? [getItemNavigationUid(row.entry)] : []));
      const from = order.indexOf(checkAnchor.current);
      const to = order.indexOf(id);
      if (from >= 0 && to >= 0) {
        onCheckedChange?.(order.slice(Math.min(from, to), Math.max(from, to) + 1), true);
        return;
      }
    }
    checkAnchor.current = id;
    onCheckedChange?.([id], !checked?.has(id));
  }

  const letters = React.useMemo(() => {
    const extra = Array.from(headers.keys()).filter((x) => x !== OTHER && !LATIN.includes(x));
    return [...LATIN, ...extra, OTHER];
  }, [headers]);

  return (
    <div className="relative flex h-full">
      <div ref={scrollRef} className="h-full min-w-0 flex-1 overflow-y-auto">
        <ul aria-label="Contacts" className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const row = rows[item.index];
            const sticky = row.type === "header" && activeHeader.current === item.index;
            const position: React.CSSProperties = sticky
              ? { position: "sticky", top: 0, height: item.size }
              : { position: "absolute", top: 0, height: item.size, transform: `translateY(${item.start}px)` };

            if (row.type === "header") {
              return (
                <li
                  key={item.key}
                  className="left-0 z-10 w-full border-b border-border/60 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
                  style={position}
                >
                  <h3 className="flex h-full items-center px-4 text-sm font-semibold text-muted-foreground">
                    {row.letter}
                  </h3>
                </li>
              );
            }

            const entry = row.entry;
            const navigationUid = getItemNavigationUid(entry);
            const isSelected = selected === navigationUid;
            const isChecked = !!checked?.has(navigationUid);
            const match = query && matchContact(entry, query);
            return (
              <li key={item.key} className="group/row left-0 w-full" style={position}>
                <button
                  type="button"
                  aria-current={isSelected ? "true" : undefined}
                  className={cn(
                    "flex h-full w-full items-center gap-3 py-0 pr-4 pl-17 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
                    isSelected && "bg-primary/15 hover:bg-primary/20",
                    isChecked && "bg-primary/10"
                  )}
                  onClick={(e) => {
                    if (selecting && e.shiftKey) {
                      e.preventDefault();
                      toggleChecked(entry, true);
                    } else {
                      onItemClick(entry);
                    }
                  }}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{match?.field === "name" ? <Highlight match={match} /> : entry.fn}</span>
                    {match && match.field !== "name" && (
                      <span className="truncate text-xs text-muted-foreground">
                        {fieldLabels[match.field]}: <Highlight match={match} />
                      </span>
                    )}
                  </span>
                </button>
                <span className="absolute top-1/2 left-4 flex size-10 -translate-y-1/2 items-center justify-center">
                  {/* biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: a tap shortcut for touch screens, which can't hover to reveal the checkbox; the checkbox is the accessible control */}
                  <span
                    className={cn(
                      "pointer-events-none flex",
                      onCheckedChange && "[@media(hover:none)]:pointer-events-auto",
                      onCheckedChange && (selecting ? "hidden" : "group-focus-within/row:hidden group-hover/row:hidden")
                    )}
                    onClick={() => toggleChecked(entry, false)}
                  >
                    <Avatar name={entry.fn} seed={entry.uid} src={photoUrl(entry)} />
                  </span>
                  {onCheckedChange && (
                    <Checkbox
                      aria-label={`Select ${entry.fn}`}
                      checked={isChecked}
                      className={cn(
                        "size-5 bg-background",
                        !selecting && "hidden group-focus-within/row:flex group-hover/row:flex"
                      )}
                      onClick={(e) => {
                        e.preventDefault();
                        toggleChecked(entry, e.shiftKey);
                      }}
                    />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        {contactCount === 0 && emptyState}
      </div>
      {contactCount > 0 && headers.size > 1 && (
        <nav
          aria-label="Jump to letter"
          className="flex w-6 shrink-0 flex-col items-center justify-center gap-px overflow-hidden pt-1 pb-24 select-none md:pb-1"
        >
          {letters.map((letter) => {
            const index = headers.get(letter);
            return (
              <button
                key={letter}
                type="button"
                aria-label={`Jump to ${letter === OTHER ? "other" : letter}`}
                disabled={index === undefined}
                className="flex max-h-5 min-h-0 w-5 flex-1 basis-0 items-center justify-center rounded text-[10px] leading-none font-semibold text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 disabled:font-normal disabled:text-muted-foreground/40"
                onClick={() => index !== undefined && virtualizer.scrollToIndex(index, { align: "start" })}
              >
                {letter}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}

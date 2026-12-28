// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import moment from "moment";
import type { View } from "react-big-calendar";
import { LockIcon } from "lucide-react";

import { Calendar as DayPicker } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

import type * as Etebase from "etebase";

import type { CachedCollection } from "../Pim/helpers";
import ImportExportMenu from "../Pim/ImportExportMenu";
import { collectionColor, isWritable, textColorFor, visibleRange } from "./helpers";
import TimeZoneClocks from "./TimeZoneClocks";

interface PropsType {
  date: Date;
  view: View;
  onDateChange: (date: Date) => void;
  collections: CachedCollection[];
  items: Map<string, Map<string, Etebase.Item>> | undefined;
  hidden: string[];
  onToggleCollection: (uid: string, visible: boolean) => void;
  className?: string;
}

export default function CalendarSidebar(props: PropsType) {
  const { date, view, onDateChange, collections, hidden, onToggleCollection } = props;
  const [month, setMonth] = React.useState(date);
  const range = visibleRange(date, view);
  const idPrefix = React.useId();

  React.useEffect(() => {
    setMonth(date);
  }, [date]);

  return (
    <div className={cn("flex flex-col gap-6", props.className)}>
      <DayPicker
        mode="single"
        aria-label="Jump to date"
        className="w-full rounded-lg border bg-card p-2 [--cell-size:--spacing(7.5)]"
        classNames={{ root: "w-full" }}
        weekStartsOn={moment.localeData().firstDayOfWeek() as 0 | 1 | 2 | 3 | 4 | 5 | 6}
        selected={date}
        month={month}
        onMonthChange={setMonth}
        required
        onSelect={(day?: Date) => day && onDateChange(day)}
        modifiers={{ period: range }}
        modifiersClassNames={{
          period: "bg-primary/15 first:rounded-l-md last:rounded-r-md dark:bg-primary/20",
        }}
      />
      <section className="flex flex-col gap-2" aria-labelledby="calendar-sidebar-calendars">
        <div className="flex items-center justify-between gap-2">
          <h3
            id="calendar-sidebar-calendars"
            className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            My calendars
          </h3>
          <ImportExportMenu
            collections={collections}
            items={props.items}
            label="Import or export calendars"
            className="-my-2 size-7 text-muted-foreground"
          />
        </div>
        <ul className="flex flex-col gap-0.5">
          {collections.map((col) => {
            const uid = col.collection.uid;
            const color = collectionColor(col);
            const visible = !hidden.includes(uid);
            const id = `${idPrefix}-${uid}`;
            return (
              <li key={uid} className="flex items-center gap-2.5 rounded-md px-1 py-1.5 hover:bg-accent/60">
                <Checkbox
                  id={id}
                  checked={visible}
                  onCheckedChange={(checked) => onToggleCollection(uid, checked === true)}
                  className="data-[state=checked]:border-transparent"
                  style={visible ? { backgroundColor: color, color: textColorFor(color) } : { borderColor: color }}
                />
                <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer truncate text-sm">
                  {col.metadata.name}
                </label>
                {!isWritable(col) && (
                  <LockIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Read-only" />
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section className="flex flex-col gap-2" aria-labelledby={`${idPrefix}-timezones`}>
        <h3
          id={`${idPrefix}-timezones`}
          className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          Time zones
        </h3>
        <TimeZoneClocks />
      </section>
    </div>
  );
}

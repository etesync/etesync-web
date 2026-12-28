// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import {
  Calendar as BigCalendar,
  momentLocalizer,
  type SlotInfo,
  type ToolbarProps,
  type View,
} from "react-big-calendar";
import withDragAndDrop, { type EventInteractionArgs } from "react-big-calendar/lib/addons/dragAndDrop";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "react-big-calendar/lib/addons/dragAndDrop/styles.css";
import moment from "moment";
import ICAL from "ical.js";
import memoize from "memoizee";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { store } from "../store";
import { appendError } from "../store/actions";

import { EventType } from "../pim-types";
import MonthYearPicker from "./MonthYearPicker";
import { AGENDA_LENGTH, textColorFor, useIsPhone, visibleRange } from "./helpers";
import { MAX_GUTTER_ZONES, useExtraZones } from "./timezones";
import { GutterZonesContext, ZoneGutterHeader, ZoneGutterWrapper } from "./ZoneGutter";
import type { AnchorRect } from "./Event";

import "./Calendar.css";

const calendarLocalizer = momentLocalizer(moment);
const DragAndDropCalendar = withDragAndDrop<EventType>(BigCalendar);

const MAX_RECURRENCE_DATE = ICAL.Time.now();
MAX_RECURRENCE_DATE.adjust(800, 0, 0, 0);

const reportedRecurrenceErrors = new WeakSet<EventType>();

const expandEntries = memoize(
  (events: EventType[]) => {
    const entries = [] as EventType[];
    for (const event of events) {
      // Events without any start date were already reported when they were loaded.
      if (!event.startDate) {
        continue;
      }
      entries.push(event);

      try {
        if (event.isRecurring()) {
          const recur = event.iterator();

          let next = recur.next(); // Skip the first one
          while ((next = recur.next())) {
            if (next.compare(MAX_RECURRENCE_DATE) > 0) {
              break;
            }

            const shift = next.subtractDateTz(event.startDate);
            const ev = event.clone();
            ev.startDate.addDuration(shift);
            ev.endDate.addDuration(shift);
            entries.push(ev);
          }
        }
      } catch (e) {
        if (!reportedRecurrenceErrors.has(event)) {
          reportedRecurrenceErrors.add(event);
          const error = new Error(
            `Event "${event.summary || event.uid}": could not expand its recurrence (${e instanceof Error ? e.message : e})`
          );
          // Dispatching while rendering would update other components mid-render.
          setTimeout(() => store.dispatch(appendError(error)), 0);
        }
      }
    }
    return entries;
  },
  { max: 1 }
);

function eventPropGetter(event: EventType) {
  const backgroundColor = event.collectionColor;
  return {
    className: event.itemUid ? undefined : "etesync-draft-event",
    style: backgroundColor ? { backgroundColor, color: textColorFor(backgroundColor) } : undefined,
  };
}

// The agenda applies the event props to the whole table row, AgendaEvent shows the color there instead.
function agendaEventPropGetter() {
  return {};
}

function agendaHeaderFormat(date: { start: Date; end: Date }, _culture: string, localizer: any) {
  const format = "ll";
  return `${localizer.format(date.start, format)} - ${localizer.format(date.end, format)}`;
}

const viewNames: { view: View; label: string }[] = [
  { view: "month", label: "Month" },
  { view: "week", label: "Week" },
  { view: "day", label: "Day" },
  { view: "agenda", label: "Agenda" },
];

export const ToolbarStartContext = React.createContext<React.ReactNode>(null);

function CalendarToolbar(props: ToolbarProps<EventType>) {
  const { label, date, view, onNavigate, onView } = props;
  const toolbarStart = React.useContext(ToolbarStartContext);

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {toolbarStart}
        <Button type="button" variant="outline" onClick={() => onNavigate("TODAY")}>
          Today
        </Button>
        <div className="flex items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Back"
            title="Back"
            onClick={() => onNavigate("PREV")}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Next"
            title="Next"
            onClick={() => onNavigate("NEXT")}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        <h2>
          <MonthYearPicker label={label} date={date} onChange={(newDate) => onNavigate("DATE", newDate)} />
        </h2>
      </div>
      <div className="inline-flex rounded-md border bg-muted p-0.5">
        {viewNames.map((x) => (
          <button
            key={x.view}
            type="button"
            aria-pressed={view === x.view}
            className={cn(
              "rounded-[calc(var(--radius)-4px)] px-3 py-1 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
              view === x.view && "bg-background text-foreground shadow-xs"
            )}
            onClick={() => onView(x.view)}
          >
            {x.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function AgendaEvent(props: { event: EventType; title: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="size-2.5 shrink-0 rounded-full bg-primary"
        style={{ backgroundColor: props.event.collectionColor }}
      />
      {props.title}
    </span>
  );
}

const components = {
  toolbar: CalendarToolbar,
  agenda: { event: AgendaEvent },
  timeGutterWrapper: ZoneGutterWrapper,
  timeGutterHeader: ZoneGutterHeader,
};
const formats = { agendaHeaderFormat: agendaHeaderFormat as any };
const scrollToTime = new Date(1970, 1, 1, 8);

interface PropsType {
  entries: EventType[];
  date: Date;
  view: View;
  onNavigate: (date: Date) => void;
  onView: (view: View) => void;
  onItemClick: (event: EventType, e: React.SyntheticEvent) => void;
  onSlotClick?: (slot: { start: Date; end: Date; allDay: boolean; anchor: AnchorRect }) => void;
  draft?: EventType;
  canModify?: (event: EventType) => boolean;
  onEventMove?: (move: { event: EventType; start: Date; end: Date; allDay: boolean }) => void;
}

function isMidnight(date: Date) {
  return date.getHours() === 0 && date.getMinutes() === 0;
}

export default function Calendar(props: PropsType) {
  const { onSlotClick, draft } = props;
  const expanded = expandEntries(props.entries);
  const entries = React.useMemo(() => (draft ? [...expanded, draft] : expanded), [expanded, draft]);
  const lastPointer = React.useRef<{ x: number; y: number }>(undefined);
  const extraZones = useExtraZones();
  const isPhone = useIsPhone();
  const gutterZones = isPhone ? [] : extraZones.slice(0, MAX_GUTTER_ZONES);
  const gutterKey = gutterZones.join(",");
  const gutterDay = React.useMemo(() => {
    const from = visibleRange(props.date, props.view).from;
    return props.view === "day" ? from : moment(from).add(3, "days").toDate();
  }, [props.date, props.view]);
  const gutterContext = React.useMemo(
    () => ({ zones: gutterKey ? gutterKey.split(",") : [], day: gutterDay }),
    [gutterKey, gutterDay]
  );

  function slotSelected(slotInfo: SlotInfo) {
    const { start, end } = slotInfo;
    const allDay = props.view === "month" || (isMidnight(start) && isMidnight(end) && end > start);
    const pointer = lastPointer.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 3 };
    const bounds = slotInfo.bounds;
    const anchor =
      slotInfo.action === "select" && bounds
        ? { x: bounds.left, y: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top }
        : { x: pointer.x, y: pointer.y, width: 0, height: 0 };
    onSlotClick?.({ start, end, allDay, anchor });
  }

  // The time grid passes copies of the events (without the class' getters), so map them back.
  function original(event: EventType) {
    return event instanceof EventType
      ? event
      : (entries.find((x) => x.component === (event as EventType).component) ?? event);
  }

  function canDrag(event: EventType) {
    const item = original(event);
    return !!item.itemUid && !item.isRecurring() && (props.canModify?.(item) ?? false);
  }

  function moved(args: EventInteractionArgs<EventType>, resize: boolean) {
    const item = original(args.event);
    let start = new Date(args.start);
    let end = new Date(args.end);
    let allDay = item.allDay;
    if (args.isAllDay && !item.allDay) {
      allDay = true;
      start = moment(start).startOf("day").toDate();
      end = moment(start).add(1, "day").toDate();
    } else if (!args.isAllDay && item.allDay && !resize && props.view !== "month") {
      allDay = false;
      end = moment(start).add(1, "hour").toDate();
    }
    if (end <= start) {
      return;
    }
    props.onEventMove?.({ event: item, start, end, allDay });
  }

  return (
    <div
      className={cn("etesync-calendar min-h-[500px] w-full min-w-0 flex-1", gutterKey && "etesync-calendar-zones")}
      onPointerUpCapture={(e) => {
        lastPointer.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <GutterZonesContext.Provider value={gutterContext}>
        <DragAndDropCalendar
          // RBC only measures the gutter width when it mounts.
          key={gutterKey}
          scrollToTime={scrollToTime}
          localizer={calendarLocalizer}
          events={entries}
          selectable
          onSelectEvent={(event, e) => {
            const item = original(event);
            if (item.itemUid) {
              props.onItemClick(item, e);
            }
          }}
          onSelectSlot={slotSelected}
          formats={formats}
          components={components}
          eventPropGetter={props.view === "agenda" ? agendaEventPropGetter : eventPropGetter}
          date={props.date}
          onNavigate={props.onNavigate}
          view={props.view}
          onView={props.onView}
          length={AGENDA_LENGTH}
          draggableAccessor={canDrag}
          resizableAccessor={canDrag}
          onEventDrop={(args) => moved(args, false)}
          onEventResize={(args) => moved(args, true)}
        />
      </GutterZonesContext.Provider>
    </div>
  );
}

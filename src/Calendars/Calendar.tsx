// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { Calendar as BigCalendar, momentLocalizer, type ToolbarProps, type View } from "react-big-calendar";
import "react-big-calendar/lib/css/react-big-calendar.css";
import moment from "moment";
import ICAL from "ical.js";
import Color from "color";
import memoize from "memoizee";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { store } from "../store";
import { appendError, setSettings } from "../store/actions";

import type { EventType } from "../pim-types";
import MonthYearPicker from "./MonthYearPicker";

import "./Calendar.css";

const calendarLocalizer = momentLocalizer(moment);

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

function textColorFor(background: string) {
  try {
    return Color(background).isLight() ? "#1c1917" : "#ffffff";
  } catch {
    return undefined;
  }
}

function eventPropGetter(event: EventType) {
  const backgroundColor = event.collectionColor;
  return {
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

function CalendarToolbar(props: ToolbarProps<EventType>) {
  const { label, date, view, onNavigate, onView } = props;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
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

const components = { toolbar: CalendarToolbar, agenda: { event: AgendaEvent } };
const formats = { agendaHeaderFormat: agendaHeaderFormat as any };
const scrollToTime = new Date(1970, 1, 1, 8);

interface PropsType {
  entries: EventType[];
  onItemClick: (contact: EventType) => void;
  onSlotClick?: (start: Date, end: Date) => void;
}

class Calendar extends React.PureComponent<PropsType> {
  public state: {
    currentDate?: Date;
    view?: View;
  };

  constructor(props: any) {
    super(props);
    this.state = { view: store.getState().settings.calendarView as View | undefined };

    this.onNavigate = this.onNavigate.bind(this);
    this.onView = this.onView.bind(this);
    this.slotClicked = this.slotClicked.bind(this);
  }

  public render() {
    const entries = expandEntries(this.props.entries);

    return (
      <div className="etesync-calendar h-[calc(100vh-230px)] min-h-[500px] w-full">
        <BigCalendar
          defaultDate={new Date()}
          scrollToTime={scrollToTime}
          localizer={calendarLocalizer}
          events={entries}
          selectable
          onSelectEvent={this.props.onItemClick as any}
          onSelectSlot={this.slotClicked as any}
          formats={formats}
          components={components}
          eventPropGetter={this.state.view === "agenda" ? agendaEventPropGetter : eventPropGetter}
          date={this.state.currentDate}
          onNavigate={this.onNavigate}
          view={this.state.view}
          onView={this.onView}
        />
      </div>
    );
  }

  private onNavigate(currentDate: Date) {
    this.setState({ currentDate });
  }

  private onView(view: View) {
    this.setState({ view });
    store.dispatch(setSettings({ calendarView: view }));
  }

  private slotClicked(slotInfo: { start: Date; end: Date }) {
    if (this.props.onSlotClick) {
      this.props.onSlotClick(slotInfo.start, slotInfo.end);
    }
  }
}

export default Calendar;

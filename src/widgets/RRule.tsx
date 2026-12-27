// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import DateTimePicker from "../widgets/DateTimePicker";
import ICAL from "ical.js";

export type RRuleOptions = ConstructorParameters<typeof ICAL.Recur>[0];

enum Ends {
  Forever,
  Until,
  After,
}

enum Months {
  Jan = 1,
  Feb,
  Mar,
  Apr,
  May,
  Jun,
  Jul,
  Aug,
  Sep,
  Oct,
  Nov,
  Dec,
}

enum WeekDay {
  Su = 1,
  Mo,
  Tu,
  We,
  Th,
  Fr,
  Sa,
}

const ordinals = [
  { value: 1, label: "First" },
  { value: 2, label: "Second" },
  { value: 3, label: "Third" },
  { value: 4, label: "Fourth" },
  { value: -1, label: "Last" },
];

/** The "nth weekday" of a monthly or yearly rule, as BYDAY=2WE or BYDAY=WE;BYSETPOS=2. */
function nthWeekday(options: RRuleOptions) {
  const byday = makeArray(options.byday as string | string[] | undefined);
  const bysetpos = makeArray(options.bysetpos as number | number[] | undefined);
  if (byday.length !== 1) {
    return undefined;
  }
  const match = /^([+-]?\d+)?([A-Z]{2})$/.exec(byday[0].toUpperCase());
  if (!match) {
    return undefined;
  }
  const ordinal = match[1] ? parseInt(match[1], 10) : bysetpos.length === 1 ? Number(bysetpos[0]) : undefined;
  return ordinal === undefined ? undefined : { ordinal, day: match[2] };
}

const weekdays: WeekDay[] = Array.from(Array(7)).map((_, i) => i + 1);
const months: Months[] = Array.from(Array(12)).map((_, i) => i + 1);
const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const endsOptions = [
  { value: Ends.Forever, label: "Forever" },
  { value: Ends.Until, label: "Until" },
  { value: Ends.After, label: "For" },
];
const frequencies = ["YEARLY", "MONTHLY", "WEEKLY", "DAILY"];

function makeArray<T>(item: T) {
  if (item === undefined) {
    return [];
  } else if (Array.isArray(item)) {
    return item;
  } else {
    return [item];
  }
}

function sanitizeByDay(item: string | string[] | undefined) {
  const ret = makeArray(item);
  return (ret as string[]).map((value) => {
    if (parseInt(value, 10) === 1) {
      return value.substr(1);
    }
    return value;
  });
}

interface PropsType {
  onChange: (rrule: RRuleOptions) => void;
  rrule: RRuleOptions;
  /** Used to fill in the defaults, e.g. the weekday when switching to "on the first Monday". */
  start?: Date;
}

export default function RRule(props: PropsType) {
  const options = props.rrule;
  const start = props.start ?? new Date();
  const nth = nthWeekday(options);
  const monthlyOrYearly = options.freq === "MONTHLY" || options.freq === "YEARLY";
  const plainWeekdays = makeArray(options.byday as string | string[] | undefined).length > 0 && !nth;
  function updateRule(newOptions: Partial<RRuleOptions>): void {
    const updatedOptions: RRuleOptions = { ...options, ...newOptions };

    for (const key of Object.keys(updatedOptions)) {
      const value = (updatedOptions as any)[key];
      if (value === undefined || value?.length === 0) {
        delete (updatedOptions as any)[key];
      }
    }
    props.onChange(updatedOptions);
  }
  function getEnds(): Ends {
    if (options.until && !options.count) {
      return Ends.Until;
    } else if (!options.until && options.count) {
      return Ends.After;
    } else {
      return Ends.Forever;
    }
  }
  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-muted/40 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Repeat</span>
        <Select
          value={options.freq}
          onValueChange={(value) =>
            updateRule({
              freq: value as RRuleOptions["freq"],
              byday: value === "WEEKLY" ? [WeekDay[start.getDay() + 1].toUpperCase()] : undefined,
              bymonthday: undefined,
              bysetpos: undefined,
              bymonth: undefined,
            })
          }
        >
          <SelectTrigger aria-label="Repeat frequency" className="w-32 bg-background">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {frequencies.map((value) => (
              <SelectItem key={value} value={value}>
                {value.toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span>every</span>
        <Input
          type="number"
          className="w-20 bg-background"
          min={1}
          max={99}
          aria-label="Repeat interval"
          value={options.interval ?? 1}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
            event.preventDefault();
            const inputNode = event.currentTarget;
            if (inputNode.value === "") {
              updateRule({ interval: 1 });
            } else if (inputNode.valueAsNumber) {
              updateRule({ interval: inputNode.valueAsNumber });
            }
          }}
        />
      </div>
      {(options.freq === "WEEKLY" || (monthlyOrYearly && plainWeekdays)) && (
        <div className="grid gap-2">
          <span className="text-sm font-medium">Weekdays</span>
          <ToggleGroup
            type="multiple"
            variant="outline"
            aria-label="Weekdays"
            className="flex-wrap bg-background"
            value={sanitizeByDay(options.byday)}
            onValueChange={(value: string[]) => updateRule({ byday: value })}
          >
            {weekdays.map((day) => (
              <ToggleGroupItem
                key={day}
                value={WeekDay[day].toUpperCase()}
                className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              >
                {WeekDay[day]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}
      {monthlyOrYearly && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Select
            value={nth ? "weekday" : "day"}
            onValueChange={(value) => {
              if (value === "weekday") {
                const ordinal = Math.ceil(start.getDate() / 7);
                const day = WeekDay[start.getDay() + 1].toUpperCase();
                updateRule({
                  byday: [`${ordinal > 4 ? -1 : ordinal}${day}`],
                  bymonthday: undefined,
                  bysetpos: undefined,
                });
              } else {
                updateRule({ byday: undefined, bysetpos: undefined, bymonthday: [start.getDate()] });
              }
            }}
          >
            <SelectTrigger aria-label="Repeat on" className="w-44 bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="day">On a day of the month</SelectItem>
              <SelectItem value="weekday">On a weekday</SelectItem>
            </SelectContent>
          </Select>
          {nth && (
            <>
              <span>on the</span>
              <Select
                value={String(nth.ordinal)}
                onValueChange={(value) => updateRule({ byday: [`${value}${nth.day}`], bysetpos: undefined })}
              >
                <SelectTrigger aria-label="Week of the month" className="w-28 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ordinals.map((x) => (
                    <SelectItem key={x.value} value={String(x.value)}>
                      {x.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={nth.day}
                onValueChange={(value) => updateRule({ byday: [`${nth.ordinal}${value}`], bysetpos: undefined })}
              >
                <SelectTrigger aria-label="Day of the week" className="w-36 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {weekdays.map((day) => (
                    <SelectItem key={day} value={WeekDay[day].toUpperCase()}>
                      {weekdayNames[day - 1]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      )}
      {monthlyOrYearly && !nth && !plainWeekdays && (
        <div className="grid gap-2">
          <Label htmlFor="rrule-month-day">Month day</Label>
          <Input
            id="rrule-month-day"
            type="number"
            className="w-24 bg-background"
            min={1}
            step={1}
            max={31}
            value={options.bymonthday ? (options.bymonthday as number[])[0] : ""}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              event.preventDefault();
              const value = event.currentTarget.value;
              const numberValue = Number(value);
              if (value === "") {
                updateRule({ bymonthday: undefined });
              } else if (numberValue < 32 && numberValue > 0) {
                updateRule({ bymonthday: [numberValue] });
              }
            }}
          />
        </div>
      )}
      {options.freq === "YEARLY" && (
        <div className="grid gap-2">
          <span className="text-sm font-medium">Months</span>
          <ToggleGroup
            type="multiple"
            variant="outline"
            aria-label="Months"
            className="flex-wrap bg-background"
            value={makeArray(options.bymonth).map(String)}
            onValueChange={(value: string[]) => updateRule({ bymonth: value.map((month) => Number(month)) })}
          >
            {months.map((month) => (
              <ToggleGroupItem
                key={month}
                value={String(month)}
                className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              >
                {Months[month]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Select
          value={String(getEnds())}
          onValueChange={(selected) => {
            const value = Number(selected);
            let updateOptions;
            if (value === Ends.Until) {
              updateOptions = { count: undefined, until: ICAL.Time.now() };
            } else if (value === Ends.After) {
              updateOptions = { until: undefined, count: 1 };
            } else {
              updateOptions = { count: undefined, until: undefined };
            }
            updateRule(updateOptions);
          }}
        >
          <SelectTrigger aria-label="Repeat ends" className="w-32 bg-background">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {endsOptions.map((x) => (
              <SelectItem key={x.value} value={String(x.value)}>
                {x.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {options.until && (
          <DateTimePicker
            dateOnly
            value={options.until?.toJSDate() || undefined}
            placeholder="Ends"
            onChange={(date?: Date) => {
              if (date) {
                updateRule({ until: ICAL.Time.fromJSDate(date, true) });
              }
            }}
          />
        )}
        {options.count && (
          <>
            <Input
              type="number"
              className="w-20 bg-background"
              min={1}
              step={1}
              aria-label="Number of events"
              value={options.count}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                event.preventDefault();
                const inputNode = event.currentTarget;
                if (inputNode.value === "") {
                  updateRule({ count: 1 });
                } else if (inputNode.valueAsNumber) {
                  updateRule({ count: inputNode.valueAsNumber });
                }
              }}
            />
            <span>events</span>
          </>
        )}
      </div>
    </div>
  );
}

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

enum MonthRepeat {
  Bysetpos,
  Bymonthday,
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

const disableComplex = true;

const weekdays: WeekDay[] = Array.from(Array(7)).map((_, i) => i + 1);
const months: Months[] = Array.from(Array(12)).map((_, i) => i + 1);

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
}

export default function RRule(props: PropsType) {
  const options = props.rrule;
  function updateRule(newOptions: Partial<RRuleOptions>, reset = false): void {
    const updatedOptions: RRuleOptions = { ...options, ...newOptions };

    if (reset) {
      props.onChange(updatedOptions);
      return;
    }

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
          onValueChange={(value) => updateRule({ freq: value as RRuleOptions["freq"] }, true)}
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
      {options.freq && options.freq !== "DAILY" && (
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
      {!disableComplex && (
        <div className="flex gap-2">
          {options.freq === "MONTHLY" && (
            <Select
              value={String(options.bysetpos ? MonthRepeat.Bysetpos : MonthRepeat.Bymonthday)}
              onValueChange={(selected) => {
                const value = Number(selected);
                if (value === MonthRepeat.Bymonthday) {
                  updateRule({ bymonthday: [1], bysetpos: undefined, bymonth: [Months.Jan] });
                } else if (value === MonthRepeat.Bysetpos) {
                  updateRule({ bysetpos: [1], bymonthday: undefined, bymonth: undefined });
                }
              }}
            >
              <SelectTrigger className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={String(MonthRepeat.Bymonthday)}>On</SelectItem>
                <SelectItem value={String(MonthRepeat.Bysetpos)}>On the</SelectItem>
              </SelectContent>
            </Select>
          )}
          {options.bysetpos && (
            <Select
              value={String((options.bysetpos as number[])[0])}
              onValueChange={(value) => updateRule({ bysetpos: [Number(value)] })}
            >
              <SelectTrigger className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">First</SelectItem>
                <SelectItem value="2">Second</SelectItem>
                <SelectItem value="3">Third</SelectItem>
                <SelectItem value="4">Fourth</SelectItem>
                <SelectItem value="-1">Last</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      )}
      {options.freq === "MONTHLY" && (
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

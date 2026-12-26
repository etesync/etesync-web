// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import moment from "moment";
import { CalendarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface PropsType {
  placeholder: string;
  value?: Date;
  dateOnly?: boolean;
  onChange: (date?: Date) => void;
  className?: string;
}

const dateFormats = ["L", "YYYY-MM-DD"];
const dateTimeFormats = ["L LT", "L HH:mm", "L H:mm", "YYYY-MM-DD HH:mm", "YYYY-MM-DDTHH:mm"];

function format(date: Date | undefined, dateOnly?: boolean) {
  return date ? moment(date).format(dateOnly ? "L" : "L LT") : "";
}

function parse(text: string, dateOnly?: boolean) {
  const parsed = moment(text.trim(), dateOnly ? dateFormats : dateTimeFormats, true);
  return parsed.isValid() ? parsed.toDate() : undefined;
}

function formatHint(dateOnly?: boolean) {
  const localeData = moment.localeData();
  return dateOnly
    ? localeData.longDateFormat("L")
    : `${localeData.longDateFormat("L")} ${localeData.longDateFormat("LT")}`;
}

export default function DateTimePicker(props: PropsType) {
  const { placeholder, value, dateOnly, onChange, className } = props;
  const [text, setText] = React.useState(() => format(value, dateOnly));
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    if (value?.getTime() !== parse(text, dateOnly)?.getTime()) {
      setText(format(value, dateOnly));
    }
  }, [value, dateOnly]);

  const invalid = text.trim() !== "" && !parse(text, dateOnly);

  function handleTextChange(newText: string) {
    setText(newText);
    onChange(parse(newText, dateOnly));
  }

  function update(date: Date) {
    setText(format(date, dateOnly));
    onChange(date);
  }

  function handleDaySelect(day: Date | undefined) {
    if (!day) {
      return;
    }
    const base = value ?? moment().startOf("hour").toDate();
    const date = new Date(day);
    date.setHours(base.getHours(), base.getMinutes(), 0, 0);
    update(date);
  }

  function handleTimeChange(time: string) {
    const [hours, minutes] = time.split(":").map((x) => parseInt(x, 10));
    if (Number.isNaN(hours) || Number.isNaN(minutes)) {
      return;
    }
    const date = new Date(value ?? new Date());
    date.setHours(hours, minutes, 0, 0);
    update(date);
  }

  return (
    <div className={cn("flex gap-2", className)}>
      <Input
        aria-label={placeholder}
        placeholder={formatHint(dateOnly)}
        value={text}
        aria-invalid={invalid || undefined}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={() => {
          const parsed = parse(text, dateOnly);
          if (parsed) {
            setText(format(parsed, dateOnly));
          }
        }}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="icon" aria-label={`change date (${placeholder})`}>
            <CalendarIcon />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end" aria-label={`Pick ${placeholder}`}>
          <Calendar
            mode="single"
            captionLayout="dropdown"
            startMonth={new Date(1900, 0)}
            endMonth={new Date(2100, 11)}
            selected={value}
            defaultMonth={value}
            onSelect={handleDaySelect}
          />
          <div className="flex items-center gap-2 border-t p-3">
            {!dateOnly && (
              <Input
                type="time"
                aria-label="Time"
                className="w-32"
                value={value ? moment(value).format("HH:mm") : ""}
                onChange={(e) => handleTimeChange(e.target.value)}
              />
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => handleDaySelect(new Date())}
            >
              Today
            </Button>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

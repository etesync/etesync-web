// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import moment from "moment";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;
const years = Array.from(Array(MAX_YEAR - MIN_YEAR + 1)).map((_, i) => MIN_YEAR + i);

interface PropsType {
  label: string;
  date: Date;
  onChange: (date: Date) => void;
}

export default function MonthYearPicker(props: PropsType) {
  const { label, date, onChange } = props;
  const [open, setOpen] = React.useState(false);
  const [year, setYear] = React.useState(date.getFullYear());
  const today = new Date();
  const monthNames = moment.months();
  const shortMonthNames = moment.monthsShort();

  function handleOpenChange(newOpen: boolean) {
    if (newOpen) {
      setYear(date.getFullYear());
    }
    setOpen(newOpen);
  }

  function selectMonth(month: number) {
    onChange(new Date(year, month, 1));
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" className="px-2 text-lg font-semibold" title="Jump to a month">
          {label}
          <ChevronDownIcon className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72" align="start" aria-label="Jump to a month">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Previous year"
            title="Previous year"
            disabled={year <= MIN_YEAR}
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeftIcon />
          </Button>
          <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
            <SelectTrigger aria-label="Year" size="sm" className="w-28 justify-center gap-1 font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              {years.map((x) => (
                <SelectItem key={x} value={String(x)}>
                  {x}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Next year"
            title="Next year"
            disabled={year >= MAX_YEAR}
            onClick={() => setYear(year + 1)}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {shortMonthNames.map((shortName, month) => {
            const selected = year === date.getFullYear() && month === date.getMonth();
            const current = year === today.getFullYear() && month === today.getMonth();
            return (
              <Button
                key={month}
                type="button"
                size="sm"
                variant={selected ? "default" : "ghost"}
                aria-label={monthNames[month]}
                aria-current={selected ? "date" : undefined}
                className={cn(current && !selected && "ring-1 ring-primary")}
                onClick={() => selectMonth(month)}
              >
                {shortName}
              </Button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

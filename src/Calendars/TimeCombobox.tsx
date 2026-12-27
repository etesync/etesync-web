// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import moment from "moment";

import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const timeFormats = ["LT", "HH:mm", "H:mm", "h:mm a", "h:mma", "h a", "ha", "HHmm", "H"];

/** Minutes since midnight of a typed time, e.g. "2:30 PM", "14:30" or "2pm". */
export function parseTime(text: string): number | undefined {
  const parsed = moment(text.trim(), timeFormats, true);
  if (!parsed.isValid()) {
    return undefined;
  }
  return parsed.hours() * 60 + parsed.minutes();
}

export function formatTime(minutes: number) {
  return moment({ hour: Math.floor(minutes / 60), minute: minutes % 60 }).format("LT");
}

export function formatDuration(minutes: number) {
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  const mins = minutes % 60;
  const parts = [];
  if (days) {
    parts.push(`${days} d`);
  }
  if (hours) {
    parts.push(`${hours} h`);
  }
  if (mins || parts.length === 0) {
    parts.push(`${mins} min`);
  }
  return parts.join(" ");
}

export interface TimeOption {
  minutes: number;
  detail?: string;
}

interface PropsType {
  label: string;
  value?: number;
  options: TimeOption[];
  onChange: (minutes: number) => void;
  className?: string;
}

export default function TimeCombobox(props: PropsType) {
  const { label, value, options, onChange } = props;
  const [text, setText] = React.useState(value === undefined ? "" : formatTime(value));
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState<number>();
  const listId = React.useId();
  const listRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (value !== parseTime(text)) {
      setText(value === undefined ? "" : formatTime(value));
    }
  }, [value]);

  const invalid = text.trim() !== "" && parseTime(text) === undefined;

  function selectedIndex() {
    if (value === undefined) {
      return 0;
    }
    const idx = options.findIndex((x) => x.minutes >= value);
    return idx === -1 ? options.length - 1 : idx;
  }

  function openList() {
    setActive(selectedIndex());
    setOpen(true);
  }

  React.useEffect(() => {
    if (open && active !== undefined) {
      listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, active]);

  function choose(minutes: number) {
    setText(formatTime(minutes));
    onChange(minutes);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openList();
        return;
      }
      const delta = e.key === "ArrowDown" ? 1 : -1;
      setActive((prev) => Math.min(options.length - 1, Math.max(0, (prev ?? selectedIndex()) + delta)));
    } else if (e.key === "Enter" && open && active !== undefined && options[active]) {
      e.preventDefault();
      choose(options[active].minutes);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          ref={inputRef}
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active !== undefined ? `${listId}-${active}` : undefined}
          aria-invalid={invalid || undefined}
          className={cn("w-32", props.className)}
          value={text}
          onClick={() => !open && openList()}
          onFocus={() => !open && openList()}
          onChange={(e) => {
            setText(e.target.value);
            const minutes = parseTime(e.target.value);
            if (minutes !== undefined) {
              onChange(minutes);
              const idx = options.findIndex((x) => x.minutes >= minutes);
              setActive(idx === -1 ? undefined : idx);
            }
          }}
          onBlur={() => {
            const minutes = parseTime(text);
            if (minutes !== undefined) {
              setText(formatTime(minutes));
            }
          }}
          onKeyDown={onKeyDown}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="max-h-64 w-auto min-w-40 overflow-y-auto p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (e.target === inputRef.current) {
            e.preventDefault();
          }
        }}
      >
        <div id={listId} role="listbox" aria-label={label} ref={listRef}>
          {options.map((option, idx) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the input handles the keyboard through aria-activedescendant
            <div
              key={option.minutes}
              id={`${listId}-${idx}`}
              data-index={idx}
              role="option"
              aria-label={
                option.detail ? `${formatTime(option.minutes)} (${option.detail})` : formatTime(option.minutes)
              }
              aria-selected={option.minutes === value}
              tabIndex={-1}
              className={cn(
                "flex cursor-default items-center justify-between gap-4 rounded-sm px-2 py-1.5 text-sm whitespace-nowrap select-none",
                idx === active && "bg-accent text-accent-foreground",
                option.minutes === value && "font-semibold"
              )}
              onMouseEnter={() => setActive(idx)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(option.minutes)}
            >
              <span>{formatTime(option.minutes)}</span>
              {option.detail && <span className="text-muted-foreground">({option.detail})</span>}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

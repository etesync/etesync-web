// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { PlusIcon, TagIcon, XIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface PropsType {
  id: string;
  value: string[];
  options: string[];
  onChange: (value: string[]) => void;
}

export default function GroupsInput(props: PropsType) {
  const { id, value, options, onChange } = props;
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listboxId = `${id}-listbox`;

  const trimmed = query.trim();
  const suggestions = options
    .filter((x) => !value.includes(x) && x.toLowerCase().includes(trimmed.toLowerCase()))
    .sort((a, b) => a.localeCompare(b));
  const canCreate = trimmed !== "" && !options.includes(trimmed) && !value.includes(trimmed);
  const choices = canCreate ? [...suggestions, trimmed] : suggestions;
  const showList = open && choices.length > 0;

  function add(name: string) {
    const group = name.trim();
    if (group && !value.includes(group)) {
      onChange([...value, group]);
    }
    setQuery("");
    setActive(-1);
  }

  function remove(name: string) {
    onChange(value.filter((x) => x !== name));
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    switch (e.key) {
      case "Enter":
        e.preventDefault();
        if (showList && active >= 0 && active < choices.length) {
          add(choices[active]);
        } else if (trimmed) {
          add(trimmed);
        }
        break;
      case "ArrowDown":
        e.preventDefault();
        setOpen(true);
        setActive((x) => Math.min(x + 1, choices.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((x) => Math.max(x - 1, -1));
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          setOpen(false);
          setActive(-1);
        }
        break;
      case "Backspace":
        if (query === "" && value.length > 0) {
          remove(value[value.length - 1]);
        }
        break;
    }
  }

  return (
    <div className="relative">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: focuses the input, which handles the keyboard */}
      <div
        className="flex min-h-9 w-full cursor-text flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1.5 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30"
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((group) => (
          <span
            key={group}
            className="inline-flex items-center gap-1 rounded-full bg-secondary py-0.5 pr-1 pl-2.5 text-xs font-medium text-secondary-foreground"
          >
            {group}
            <button
              type="button"
              className="rounded-full p-0.5 text-muted-foreground outline-none hover:bg-black/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 dark:hover:bg-white/10"
              aria-label={`Remove ${group}`}
              title={`Remove ${group}`}
              onClick={(e) => {
                e.stopPropagation();
                remove(group);
              }}
            >
              <XIcon className="size-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listboxId}-${active}` : undefined}
          autoComplete="off"
          placeholder={value.length === 0 ? "Add to groups…" : undefined}
          className="h-6 min-w-24 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            setQuery("");
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {showList && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Group suggestions"
          className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {choices.map((choice, idx) => {
            const isNew = canCreate && idx === choices.length - 1;
            return (
              // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/useFocusableInteractive: the combobox input keeps focus and handles the keyboard (aria-activedescendant)
              <div
                key={isNew ? `new:${choice}` : choice}
                id={`${listboxId}-${idx}`}
                role="option"
                aria-selected={idx === active}
                className={cn(
                  "flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm select-none hover:bg-accent [&_svg]:size-4 [&_svg]:text-muted-foreground",
                  idx === active && "bg-accent"
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => add(choice)}
              >
                {isNew ? <PlusIcon /> : <TagIcon />}
                {isNew ? `Create “${choice}”` : choice}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

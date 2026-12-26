// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CheckIcon, ChevronsUpDownIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import type { TaskType } from "../pim-types";

interface PropsType {
  id: string;
  value?: string;
  candidates: TaskType[];
  onChange: (uid: string | undefined) => void;
}

export default function ParentTaskPicker(props: PropsType) {
  const { id, value, candidates, onChange } = props;
  const [open, setOpen] = React.useState(false);
  const selected = value ? candidates.find((x) => x.uid === value) : undefined;
  const label = value ? (selected ? selected.title || "Untitled task" : "Unknown task") : "No parent task";

  return (
    <div className="flex gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className={cn("min-w-0 flex-1 justify-between font-normal", !value && "text-muted-foreground")}
          >
            <span className="truncate">{label}</span>
            <ChevronsUpDownIcon className="opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
          <Command>
            <CommandInput placeholder="Search tasks" />
            <CommandList>
              <CommandEmpty>No task found.</CommandEmpty>
              {candidates.map((task) => (
                <CommandItem
                  key={task.uid}
                  value={task.uid}
                  keywords={[task.title ?? ""]}
                  onSelect={() => {
                    onChange(task.uid);
                    setOpen(false);
                  }}
                >
                  <CheckIcon className={cn(value === task.uid ? "opacity-100" : "opacity-0")} />
                  <span className={cn("truncate", task.finished && "text-muted-foreground line-through")}>
                    {task.title || "Untitled task"}
                  </span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Remove parent task"
          title="Remove parent task"
          onClick={() => onChange(undefined)}
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}

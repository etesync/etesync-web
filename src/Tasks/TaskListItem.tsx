// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CalendarIcon, CheckIcon, ListPlusIcon, RepeatIcon } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { TaskType } from "../pim-types";
import { mapPriority, formatDate } from "../helpers";
import { priorityClasses } from "./priority";

interface PropsType {
  entry: TaskType;
  nestedItems?: React.ReactNode[];
  onClick: (task: TaskType) => void;
  onToggleComplete: (task: TaskType, completed: boolean) => void;
  onAddSubtask?: (task: TaskType) => void;
  selected?: boolean;
}

export default React.memo(function TaskListItem(props: PropsType) {
  const { entry: task, nestedItems, onClick, onToggleComplete, onAddSubtask, selected } = props;
  const title = task.title;
  const priority = priorityClasses[mapPriority(task.priority)];
  const tags = task.tags.filter((tag) => tag);

  return (
    <li>
      <div
        className={cn(
          "group flex items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60",
          selected && "bg-accent hover:bg-accent"
        )}
      >
        <CheckboxPrimitive.Root
          aria-label={`Completed: ${title}`}
          checked={task.finished}
          onCheckedChange={(checked) => onToggleComplete(task, checked === true)}
          className={cn(
            "mt-0.5 grid size-5 shrink-0 place-content-center rounded-full border-2 text-white transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            priority.border,
            priority.checked
          )}
        >
          <CheckboxPrimitive.Indicator>
            <CheckIcon className="size-3.5" strokeWidth={3} />
          </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
        <button
          type="button"
          className="flex min-w-0 flex-1 flex-col gap-1 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          aria-current={selected || undefined}
          onClick={() => onClick(task)}
        >
          <span className={cn("break-words", task.finished && "text-muted-foreground line-through")}>{title}</span>
          {(task.dueDate || task.rrule || tags.length > 0) && (
            <span className="flex flex-wrap items-center gap-1.5">
              {task.dueDate && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs",
                    task.overdue && !task.finished
                      ? "bg-destructive/10 text-destructive"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="size-3" aria-hidden />
                  {`Due ${formatDate(task.dueDate)}`}
                </span>
              )}
              {task.rrule && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <RepeatIcon className="size-3" aria-hidden />
                  {`repeats ${task.rrule.freq.toLowerCase()}`}
                </span>
              )}
              {tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="font-normal">
                  {tag}
                </Badge>
              ))}
            </span>
          )}
        </button>
        {onAddSubtask && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="-my-1 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
            aria-label={`Add subtask to ${title}`}
            title="Add subtask"
            onClick={() => onAddSubtask(task)}
          >
            <ListPlusIcon />
          </Button>
        )}
      </div>
      {nestedItems && nestedItems.length > 0 && <ul className="ml-4 border-l pl-3">{nestedItems}</ul>}
    </li>
  );
});

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import moment from "moment";
import {
  CalendarArrowUpIcon,
  CalendarDaysIcon,
  CalendarIcon,
  CalendarX2Icon,
  CheckIcon,
  ChevronRightIcon,
  FlagIcon,
  ListChecksIcon,
  ListPlusIcon,
  RepeatIcon,
  SunIcon,
  SunriseIcon,
} from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import type { TaskPriorityType, TaskType } from "../pim-types";
import { mapPriority, formatDate } from "../helpers";
import { priorityClasses, priorityOptions } from "./priority";
import { describeDue, nextMonday } from "./dates";

export interface TaskChanges {
  title?: string;
  /** null clears the due date. */
  due?: Date | null;
  priority?: TaskPriorityType;
}

interface PropsType {
  entry: TaskType;
  nestedItems?: React.ReactNode[];
  onClick: (task: TaskType) => void;
  onToggleComplete: (task: TaskType, completed: boolean) => void;
  onAddSubtask?: (task: TaskType) => void;
  /** Not set for read-only tasks. */
  onChange?: (task: TaskType, changes: TaskChanges) => void;
  selected?: boolean;
  hasChildren?: boolean;
  collapsed?: boolean;
  onToggleCollapsed?: (task: TaskType) => void;
  /** Of the direct subtasks, including completed ones that aren't shown. */
  progress?: { done: number; total: number };
}

const rowActionClass =
  "text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100";

function DueDatePicker(props: { task: TaskType; onChange: (due: Date | null) => void }) {
  const { task, onChange } = props;
  const [open, setOpen] = React.useState(false);
  const [picking, setPicking] = React.useState(false);
  const title = task.title;
  const current = task.dueDate?.toJSDate();

  function pick(date: Date | null) {
    setOpen(false);
    onChange(date);
  }

  const startOfToday = moment().startOf("day");
  const options = [
    { label: "Today", icon: <SunIcon />, date: startOfToday.toDate() },
    { label: "Tomorrow", icon: <SunriseIcon />, date: startOfToday.clone().add(1, "day").toDate() },
    { label: "Next week", icon: <CalendarArrowUpIcon />, date: nextMonday() },
  ];

  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setPicking(false);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className={rowActionClass}
          aria-label={`Set due date for ${title}`}
          title="Set due date"
        >
          <CalendarIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-1" aria-label={`Due date for ${title}`}>
        {picking ? (
          <Calendar
            mode="single"
            selected={current}
            defaultMonth={current}
            onSelect={(date) => date && pick(date)}
            autoFocus
          />
        ) : (
          <div className="flex w-48 flex-col">
            {options.map((option) => (
              <Button
                key={option.label}
                variant="ghost"
                size="sm"
                className="justify-start font-normal [&_svg]:text-muted-foreground"
                onClick={() => pick(option.date)}
              >
                {option.icon}
                {option.label}
                <span className="ml-auto text-xs text-muted-foreground">{moment(option.date).format("ddd")}</span>
              </Button>
            ))}
            <Button
              variant="ghost"
              size="sm"
              className="justify-start font-normal [&_svg]:text-muted-foreground"
              onClick={() => setPicking(true)}
            >
              <CalendarDaysIcon />
              Pick date…
            </Button>
            {current && (
              <Button
                variant="ghost"
                size="sm"
                className="justify-start font-normal [&_svg]:text-muted-foreground"
                onClick={() => pick(null)}
              >
                <CalendarX2Icon />
                No date
              </Button>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function PriorityPicker(props: { task: TaskType; onChange: (priority: TaskPriorityType) => void }) {
  const { task, onChange } = props;
  const value = mapPriority(task.priority);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className={rowActionClass}
          aria-label={`Set priority for ${task.title}`}
          title="Set priority"
        >
          <FlagIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuLabel>Priority</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={String(value)} onValueChange={(x) => onChange(Number(x) as TaskPriorityType)}>
          {[...priorityOptions].reverse().map((option) => (
            <DropdownMenuRadioItem key={option.value} value={String(option.value)}>
              <FlagIcon className={priorityClasses[option.value].text} aria-hidden />
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TitleEditor(props: { initial: string; onDone: (title?: string) => void }) {
  const [value, setValue] = React.useState(props.initial);
  const done = React.useRef(false);

  function finish(save: boolean) {
    if (done.current) {
      return;
    }
    done.current = true;
    const trimmed = value.trim();
    props.onDone(save && trimmed && trimmed !== props.initial ? trimmed : undefined);
  }

  return (
    <input
      aria-label="Task title"
      className="-mx-1 -my-0.5 w-full min-w-0 rounded-sm border bg-background px-1 py-0.5 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      value={value}
      // biome-ignore lint/a11y/noAutofocus: the field only appears when the user asks to rename
      autoFocus
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          finish(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          finish(false);
        }
      }}
    />
  );
}

export default React.memo(function TaskListItem(props: PropsType) {
  const { entry: task, nestedItems, onClick, onToggleComplete, onAddSubtask, onChange, selected, progress } = props;
  const [renaming, setRenaming] = React.useState(false);
  const titleButton = React.useRef<HTMLButtonElement>(null);
  const title = task.title;
  const priority = priorityClasses[mapPriority(task.priority)];
  const tags = task.tags.filter((tag) => tag);
  const due = task.dueDate;
  const description = task.description?.replace(/\s+/g, " ").trim();

  function finishRename(newTitle?: string) {
    setRenaming(false);
    if (newTitle !== undefined) {
      onChange!(task, { title: newTitle });
    }
    requestAnimationFrame(() => titleButton.current?.focus());
  }

  return (
    <li>
      <div
        className={cn(
          "group relative flex items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60",
          selected && "bg-accent hover:bg-accent"
        )}
      >
        <button
          type="button"
          aria-label={`Open ${title || "Untitled task"}`}
          aria-current={selected || undefined}
          className="absolute inset-0 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          onClick={() => onClick(task)}
          onKeyDown={(e) => {
            if (e.key === "F2" && onChange) {
              e.preventDefault();
              setRenaming(true);
            }
          }}
        />
        {props.hasChildren && (
          <button
            type="button"
            aria-expanded={!props.collapsed}
            aria-label={`${props.collapsed ? "Expand" : "Collapse"} subtasks of ${title}`}
            title={props.collapsed ? "Show subtasks" : "Hide subtasks"}
            className="absolute top-2.5 -left-4 grid size-4 place-content-center rounded-sm after:absolute after:-inset-1.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={() => props.onToggleCollapsed?.(task)}
          >
            <ChevronRightIcon className={cn("size-4 transition-transform", !props.collapsed && "rotate-90")} />
          </button>
        )}
        <CheckboxPrimitive.Root
          aria-label={`Completed: ${title}`}
          checked={task.finished}
          onCheckedChange={(checked) => onToggleComplete(task, checked === true)}
          className={cn(
            "relative mt-0.5 grid size-5 shrink-0 place-content-center rounded-full border-2 text-white transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            priority.border,
            priority.checked
          )}
        >
          <CheckboxPrimitive.Indicator>
            <CheckIcon className="size-3.5" strokeWidth={3} />
          </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
        <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-1">
          {renaming ? (
            <div className="pointer-events-auto">
              <TitleEditor initial={title ?? ""} onDone={finishRename} />
            </div>
          ) : onChange ? (
            <span className="flex min-w-0">
              <button
                ref={titleButton}
                type="button"
                title="Rename"
                className={cn(
                  "pointer-events-auto min-w-0 cursor-text rounded-sm text-left break-words outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  task.finished && "text-muted-foreground line-through"
                )}
                onClick={() => setRenaming(true)}
                onKeyDown={(e) => {
                  if (e.key === "F2") {
                    e.preventDefault();
                    setRenaming(true);
                  }
                }}
              >
                {title}
              </button>
            </span>
          ) : (
            <span className={cn("break-words", task.finished && "text-muted-foreground line-through")}>{title}</span>
          )}
          {description && (
            <span className="truncate text-sm text-muted-foreground" title={task.description}>
              {description}
            </span>
          )}
          {(due || task.rrule || tags.length > 0 || progress) && (
            <span className="flex flex-wrap items-center gap-1.5">
              {progress && (
                <span
                  title={`${progress.done} of ${progress.total} subtasks completed`}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs tabular-nums",
                    progress.done === progress.total
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  <ListChecksIcon className="size-3" aria-hidden />
                  <span className="sr-only">Subtasks completed: </span>
                  {`${progress.done}/${progress.total}`}
                </span>
              )}
              {due && (
                <span
                  title={`Due ${formatDate(due)}`}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs",
                    task.overdue && !task.finished
                      ? "bg-destructive/10 text-destructive"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="size-3" aria-hidden />
                  <span className="sr-only">Due </span>
                  {describeDue(due.toJSDate(), !due.isDate)}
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
        </div>
        <div className="relative -my-1 flex shrink-0 items-center">
          {onChange && (
            <>
              <DueDatePicker task={task} onChange={(date) => onChange(task, { due: date })} />
              <PriorityPicker task={task} onChange={(value) => onChange(task, { priority: value })} />
            </>
          )}
          {onAddSubtask && (
            <Button
              variant="ghost"
              size="icon-sm"
              className={rowActionClass}
              aria-label={`Add subtask to ${title}`}
              title="Add subtask"
              onClick={() => onAddSubtask(task)}
            >
              <ListPlusIcon />
            </Button>
          )}
        </div>
      </div>
      {nestedItems && nestedItems.length > 0 && <ul className="ml-4 border-l pl-5">{nestedItems}</ul>}
    </li>
  );
});

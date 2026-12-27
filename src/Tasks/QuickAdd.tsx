// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { useSelector } from "react-redux";

import ICAL from "ical.js";

import * as uuid from "uuid";

import { CalendarIcon, FlagIcon, PlusIcon, TagIcon, XIcon } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { TaskType, type PimType, TaskStatusType } from "../pim-types";
import type { CachedCollection } from "../Pim/helpers";
import type { StoreState } from "../store";
import { describeDue, icalDue } from "./dates";
import { priorityClasses, priorityOptions } from "./priority";
import { type QuickAddPart, parseQuickAdd } from "./quickAddParser";

export interface QuickAddDefaults {
  collectionUid?: string;
  tags?: string[];
  dueToday?: boolean;
}

interface PropsType {
  onSubmit: (item: PimType, journalUid: string, originalItem?: PimType) => void;
  defaultCollection: CachedCollection;
  defaults?: QuickAddDefaults;
}

function Chip(props: { icon: React.ReactNode; label: string; className?: string; onRemove: () => void }) {
  return (
    <li
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-primary/15 py-0.5 pr-0.5 pl-2 text-xs font-medium text-foreground [&_svg]:size-3",
        props.className
      )}
    >
      {props.icon}
      <span>{props.label}</span>
      <button
        type="button"
        className="rounded-full p-0.5 text-muted-foreground outline-none hover:bg-black/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 dark:hover:bg-white/10"
        aria-label={`Keep "${props.label}" in the title`}
        title="Keep as text"
        onClick={props.onRemove}
      >
        <XIcon />
      </button>
    </li>
  );
}

function QuickAdd(props: PropsType) {
  const [text, setText] = React.useState("");
  const [focused, setFocused] = React.useState(false);
  const [ignore, setIgnore] = React.useState<ReadonlySet<QuickAddPart>>(new Set());
  const locale = useSelector((state: StoreState) => state.settings.locale);
  const { onSubmit: save, defaultCollection, defaults } = props;

  const parsed = React.useMemo(() => parseQuickAdd(text, { locale, ignore }), [text, locale, ignore]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setText(e.target.value);
    if (!e.target.value.trim()) {
      setIgnore(new Set());
    }
  }

  function ignorePart(part: QuickAddPart) {
    setIgnore(new Set([...ignore, part]));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!text.trim()) {
      return;
    }

    const task = new TaskType(null);
    task.uid = uuid.v4();
    task.title = parsed.title;
    task.status = TaskStatusType.NeedsAction;
    task.lastModified = ICAL.Time.now();
    const utcNow = ICAL.Time.fromJSDate(new Date(), true);
    task.component.updatePropertyWithValue("created", utcNow);
    task.component.updatePropertyWithValue("dtstamp", utcNow);

    const tags = [...(defaults?.tags ?? [])];
    for (const tag of parsed.tags) {
      if (!tags.includes(tag)) {
        tags.push(tag);
      }
    }
    if (tags.length > 0) {
      task.tags = tags;
    }
    if (parsed.priority) {
      task.priority = parsed.priority;
    }
    if (parsed.due) {
      task.dueDate = icalDue(parsed.due.date, parsed.due.hasTime);
    } else if (defaults?.dueToday) {
      task.dueDate = icalDue(new Date(), false);
    }

    save(task, defaultCollection.collection.uid, undefined);

    setText("");
    setIgnore(new Set());
  }

  const priority = parsed.priority ? priorityOptions.find((x) => x.value === parsed.priority) : undefined;
  const chips = parsed.due || priority || parsed.tags.length > 0;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <div className="relative">
        <PlusIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          id="task-quick-add"
          aria-label="Add a new task"
          aria-describedby={chips ? "task-quick-add-preview" : undefined}
          placeholder="Add a task"
          autoComplete="off"
          className="h-11 pl-9"
          value={text}
          onChange={handleChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </div>
      {focused && !text && (
        <p className="px-1 text-xs text-muted-foreground">
          Try "Call mom tomorrow 5pm !high #family" to set a due date, priority and tags.
        </p>
      )}
      {chips && (
        <ul id="task-quick-add-preview" aria-label="Recognized" className="flex flex-wrap items-center gap-1.5 px-1">
          {parsed.due && (
            <Chip
              icon={<CalendarIcon aria-hidden />}
              label={`Due ${describeDue(parsed.due.date, parsed.due.hasTime)}`}
              onRemove={() => ignorePart("due")}
            />
          )}
          {priority && (
            <Chip
              icon={<FlagIcon aria-hidden className={priorityClasses[priority.value].text} />}
              label={`${priority.label} priority`}
              onRemove={() => ignorePart("priority")}
            />
          )}
          {parsed.tags.map((tag) => (
            <Chip
              key={tag}
              icon={<TagIcon aria-hidden />}
              label={`#${tag}`}
              className="bg-muted"
              onRemove={() => ignorePart("tags")}
            />
          ))}
        </ul>
      )}
    </form>
  );
}

export default QuickAdd;

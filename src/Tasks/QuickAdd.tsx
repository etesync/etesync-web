// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import ICAL from "ical.js";

import * as uuid from "uuid";

import { PlusIcon } from "lucide-react";

import { Input } from "@/components/ui/input";

import { TaskType, type PimType, TaskStatusType } from "../pim-types";
import type { CachedCollection } from "../Pim/helpers";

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

function QuickAdd(props: PropsType) {
  const [title, setTitle] = React.useState("");
  const { onSubmit: save, defaultCollection } = props;

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setTitle(e.target.value);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim()) {
      return;
    }

    const task = new TaskType(null);
    task.uid = uuid.v4();
    task.title = title;
    task.status = TaskStatusType.NeedsAction;
    const now = ICAL.Time.now();
    task.lastModified = now;
    const utcNow = ICAL.Time.fromJSDate(new Date(), true);
    task.component.updatePropertyWithValue("created", utcNow);
    task.component.updatePropertyWithValue("dtstamp", utcNow);
    if (props.defaults?.tags?.length) {
      task.tags = props.defaults.tags;
    }
    if (props.defaults?.dueToday) {
      task.dueDate = ICAL.Time.fromData({ ...ICAL.Time.now().toJSON(), isDate: true });
    }

    save(task, defaultCollection.collection.uid, undefined);

    setTitle("");
  }

  return (
    <form onSubmit={handleSubmit} className="relative">
      <PlusIcon
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        id="task-quick-add"
        aria-label="Add a new task"
        placeholder="Add a new task"
        autoComplete="off"
        className="h-11 pl-9"
        value={title}
        onChange={handleChange}
      />
    </form>
  );
}

export default QuickAdd;

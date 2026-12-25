// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import ICAL from "ical.js";

import * as uuid from "uuid";

import TextField from "@material-ui/core/TextField";

import { TaskType, type PimType, TaskStatusType } from "../pim-types";
import type { CachedCollection } from "../Pim/helpers";

interface PropsType {
  style: React.CSSProperties;
  onSubmit: (item: PimType, journalUid: string, originalItem?: PimType) => void;
  defaultCollection: CachedCollection;
}

function QuickAdd(props: PropsType) {
  const [title, setTitle] = React.useState("");
  const { style, onSubmit: save, defaultCollection } = props;

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setTitle(e.target.value);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const task = new TaskType(null);
    task.uid = uuid.v4();
    task.title = title;
    task.status = TaskStatusType.NeedsAction;
    task.lastModified = ICAL.Time.now();

    save(task, defaultCollection.collection.uid, undefined);

    setTitle("");
  }

  return (
    <form onSubmit={handleSubmit} style={style}>
      <TextField
        id="task-quick-add"
        label="Add a new task"
        variant="outlined"
        fullWidth
        value={title}
        onChange={handleChange}
      />
    </form>
  );
}

export default QuickAdd;

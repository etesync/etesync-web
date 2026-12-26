// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { CircleCheckIcon, CircleIcon, CornerLeftUpIcon, MapPinIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import PimItemHeader from "../components/PimItemHeader";

import { formatDate, formatOurTimezoneOffset } from "../helpers";

import type { TaskType } from "../pim-types";

interface PropsType {
  item: TaskType;
  parent?: TaskType;
  subtasks: TaskType[];
  onTaskClick: (task: TaskType) => void;
}

function sortSubtasks(a: TaskType, b: TaskType) {
  if (!!a.finished !== !!b.finished) {
    return a.finished ? 1 : -1;
  }
  return (a.title ?? "").localeCompare(b.title ?? "");
}

export default function Task(props: PropsType) {
  const { item, parent, onTaskClick } = props;
  const subtasks = [...props.subtasks].sort(sortSubtasks);
  const timezone = item.timezone;

  return (
    <div className="overflow-hidden rounded-lg border">
      <PimItemHeader text={item.summary} backgroundColor={item.collectionColor}>
        <div className="flex flex-col gap-1">
          {item.startDate && (
            <div>
              Start: {formatDate(item.startDate)} {timezone && <small>({formatOurTimezoneOffset()})</small>}
            </div>
          )}
          {item.dueDate && (
            <div>
              Due: {formatDate(item.dueDate)} {timezone && <small>({formatOurTimezoneOffset()})</small>}
            </div>
          )}
          {item.location && (
            <div className="flex items-center gap-1">
              <MapPinIcon className="size-4 shrink-0" aria-hidden />
              {item.location}
            </div>
          )}
        </div>
      </PimItemHeader>
      {(parent || item.description || item.attendees.length > 0 || subtasks.length > 0) && (
        <div className="flex flex-col gap-3 p-4">
          {parent && (
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <CornerLeftUpIcon className="size-4 shrink-0" aria-hidden />
              Subtask of
              <button
                type="button"
                className="min-w-0 truncate rounded-sm font-medium text-link underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                onClick={() => onTaskClick(parent)}
              >
                {parent.title || "Untitled task"}
              </button>
            </div>
          )}
          {item.description && <p className="break-words whitespace-pre-wrap">{item.description}</p>}
          {item.attendees.length > 0 && (
            <div className="text-sm text-muted-foreground">
              Attendees: {item.attendees.map((x) => x.getFirstValue()).join(", ")}
            </div>
          )}
          {subtasks.length > 0 && (
            <section aria-labelledby="task-subtasks-heading" className="flex flex-col gap-1">
              <h3 id="task-subtasks-heading" className="text-sm font-medium">
                Subtasks
              </h3>
              <ul className="flex flex-col">
                {subtasks.map((subtask) => (
                  <li key={subtask.uid}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      onClick={() => onTaskClick(subtask)}
                    >
                      {subtask.finished ? (
                        <CircleCheckIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Completed" />
                      ) : (
                        <CircleIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <span
                        className={cn("min-w-0 break-words", subtask.finished && "text-muted-foreground line-through")}
                      >
                        {subtask.title || "Untitled task"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import * as Etebase from "etebase";

import { type TaskType, type PimType, TaskStatusType } from "../pim-types";

import { useSelector } from "react-redux";

import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import Fuse from "fuse.js";

import ICAL from "ical.js";

import TaskListItem, { type TaskChanges } from "./TaskListItem";
import { icalDue } from "./dates";
import Sidebar from "./Sidebar";
import Toolbar from "./Toolbar";
import QuickAdd, { type QuickAddDefaults } from "./QuickAdd";
import { COLLECTION_PREFIX, TAG_PREFIX, groupTasks, matchesFilter } from "./filters";

import type { StoreState } from "../store";
import { formatDate } from "../helpers";
import { type CachedCollection, defaultColor } from "../Pim/helpers";
import { pushMessage, setSettings } from "../store/actions";
import { useAppDispatch } from "../store";
import { useMediaQuery } from "./useMediaQuery";
import ConfirmationDialog from "../widgets/ConfirmationDialog";

function sortCompleted(a: TaskType, b: TaskType) {
  return !!a.finished === !!b.finished ? 0 : a.finished ? 1 : -1;
}

function sortLastModifiedDate(aIn: TaskType, bIn: TaskType) {
  const a = aIn.lastModified?.toJSDate() ?? new Date(0);
  const b = bIn.lastModified?.toJSDate() ?? new Date(0);
  return a > b ? -1 : a < b ? 1 : 0;
}

function createdTime(task: TaskType) {
  const time = (task.component.getFirstPropertyValue("created") ??
    task.component.getFirstPropertyValue("dtstamp")) as ICAL.Time | null;
  return time?.toJSDate().getTime() ?? 0;
}

function sortCreated(a: TaskType, b: TaskType) {
  return createdTime(b) - createdTime(a);
}

function sortDueDate(aIn: TaskType, bIn: TaskType) {
  const impossiblyLargeDate = 8640000000000000;
  const a = aIn.dueDate?.toJSDate() ?? new Date(impossiblyLargeDate);
  const b = bIn.dueDate?.toJSDate() ?? new Date(impossiblyLargeDate);
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortPriority(aIn: TaskType, bIn: TaskType) {
  // Intentionally converts 0/undefined to 10 (1 more than lowest priority) to sort to back of the list
  const a = aIn.priority || 10;
  const b = bIn.priority || 10;
  return a - b;
}

function sortTitle(aIn: TaskType, bIn: TaskType) {
  const a = aIn.title ?? "";
  const b = bIn.title ?? "";
  return a.localeCompare(b);
}

function getSortFunction(sortOrder: string) {
  const sortFunctions: (typeof sortTitle)[] = [sortCompleted];

  switch (sortOrder) {
    case "smart":
      sortFunctions.push(sortPriority);
      sortFunctions.push(sortDueDate);
      sortFunctions.push(sortTitle);
      break;
    case "dueDate":
      sortFunctions.push(sortDueDate);
      break;
    case "priority":
      sortFunctions.push(sortPriority);
      sortFunctions.push(sortDueDate);
      break;
    case "title":
      sortFunctions.push(sortTitle);
      break;
    case "created":
      sortFunctions.push(sortCreated);
      break;
    case "lastModifiedDate":
      // Do nothing because it's the last sort function anyway
      break;
  }

  sortFunctions.push(sortLastModifiedDate);

  return (a: TaskType, b: TaskType) => {
    for (const sortFunction of sortFunctions) {
      const ret = sortFunction(a, b);
      if (ret !== 0) {
        return ret;
      }
    }

    return 0;
  };
}

const collapsedKey = "etesync-tasks-collapsed";

function loadCollapsed(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(collapsedKey) ?? "[]"));
  } catch {
    return new Set();
  }
}

function saveCollapsed(collapsed: Set<string>) {
  try {
    sessionStorage.setItem(collapsedKey, JSON.stringify([...collapsed]));
  } catch {
    // Not being able to remember it isn't worth bothering the user about.
  }
}

interface PropsType {
  entries: TaskType[];
  collections: CachedCollection[];
  onItemClick: (entry: TaskType) => void;
  onAddSubtask: (entry: TaskType) => void;
  onItemSave: (item: PimType, journalUid: string, originalItem?: PimType) => Promise<void>;
  onNewTask: () => void;
  onDeleteTasks: (tasks: TaskType[]) => Promise<void>;
  selected?: string;
  panelOpen: boolean;
  menu?: React.ReactNode;
}

export default function TaskList(props: PropsType) {
  const [showCompleted, setShowCompleted] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const settings = useSelector((state: StoreState) => state.settings.taskSettings);
  const { filterBy, sortBy } = settings;
  const showHidden = settings.showHidden ?? true;
  const setShowHidden = (value: boolean) => dispatch(setSettings({ taskSettings: { ...settings, showHidden: value } }));
  const dispatch = useAppDispatch();
  const wide = useMediaQuery("(min-width: 1024px)");
  const [sidebarHidden, setSidebarHidden] = React.useState(false);
  const [sidebarSheetOpen, setSidebarSheetOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(loadCollapsed);
  const [confirmClear, setConfirmClear] = React.useState(false);

  const { onItemClick, onAddSubtask, selected } = props;

  function toggleSidebar() {
    if (wide) {
      setSidebarHidden(!sidebarHidden);
    } else {
      setSidebarSheetOpen(true);
    }
  }

  const writableCollections = new Set(
    props.collections
      .filter((x) => x.collection.accessLevel !== Etebase.CollectionAccessLevel.ReadOnly)
      .map((x) => x.collection.uid)
  );

  const handleToggleComplete = async (task: TaskType, completed: boolean) => {
    const clonedTask = task.clone();
    clonedTask.status = completed ? TaskStatusType.Completed : TaskStatusType.NeedsAction;

    const nextTask = completed ? task.getNextOccurence() : null;

    try {
      await props.onItemSave(clonedTask, task.collectionUid!, task);
      if (nextTask) {
        await props.onItemSave(nextTask, task.collectionUid!);
        dispatch(
          pushMessage({
            message: `${nextTask.title} rescheduled for ${formatDate(nextTask.startDate ?? nextTask.dueDate)}`,
            severity: "success",
          })
        );
      }
    } catch (_e) {
      dispatch(
        pushMessage({ message: "Failed to save changes. This may be due to a network error.", severity: "error" })
      );
    }
  };

  const handleChange = async (task: TaskType, changes: TaskChanges) => {
    const clonedTask = task.clone();
    if (changes.title !== undefined) {
      clonedTask.title = changes.title;
    }
    if (changes.priority !== undefined) {
      clonedTask.priority = changes.priority;
    }
    if (changes.due === null) {
      clonedTask.dueDate = undefined;
    } else if (changes.due) {
      const previous = task.dueDate;
      if (previous && !previous.isDate) {
        const time = previous.toJSDate();
        const date = new Date(changes.due);
        date.setHours(time.getHours(), time.getMinutes(), 0, 0);
        clonedTask.dueDate = icalDue(date, true);
      } else {
        clonedTask.dueDate = icalDue(changes.due, false);
      }
    }
    clonedTask.lastModified = ICAL.Time.now();

    try {
      await props.onItemSave(clonedTask, task.collectionUid!, task);
    } catch (_e) {
      dispatch(
        pushMessage({ message: "Failed to save changes. This may be due to a network error.", severity: "error" })
      );
    }
  };

  const potentialEntries = React.useMemo(() => {
    if (searchTerm) {
      const result = new Fuse(props.entries, {
        shouldSort: true,
        threshold: 0.6,
        maxPatternLength: 32,
        minMatchCharLength: 2,
        keys: ["title", "desc"],
      }).search(searchTerm);
      return result.map((x) => x.item);
    } else {
      return props.entries.filter((x) => (showCompleted || !x.finished) && (showHidden || !x.hidden));
    }
  }, [showCompleted, props.entries, searchTerm, showHidden]);

  const knownFilter =
    !filterBy?.startsWith(COLLECTION_PREFIX) ||
    props.collections.some((x) => `${COLLECTION_PREFIX}${x.collection.uid}` === filterBy);
  const activeFilter = knownFilter ? filterBy : null;
  const entries = potentialEntries.filter((x) => matchesFilter(x, activeFilter));
  const sortFunction = getSortFunction(sortBy);

  const progress = React.useMemo(() => {
    const ret = new Map<string, { done: number; total: number }>();
    for (const task of props.entries) {
      const parent = task.relatedTo;
      if (!parent || parent === task.uid) {
        continue;
      }
      const key = `${task.collectionUid}|${parent}`;
      const cur = ret.get(key) ?? { done: 0, total: 0 };
      cur.total++;
      if (task.finished) {
        cur.done++;
      }
      ret.set(key, cur);
    }
    return ret;
  }, [props.entries]);

  function toggleCollapsed(task: TaskType) {
    const key = `${task.collectionUid}|${task.uid}`;
    const next = new Set(collapsed);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    setCollapsed(next);
    saveCollapsed(next);
  }

  function renderTree(tasks: TaskType[]) {
    const uids = new Set(tasks.map((x) => x.uid));
    const childrenMap = new Map<string, TaskType[]>();
    const roots: TaskType[] = [];
    for (const task of tasks) {
      const parent = task.relatedTo;
      if (parent && parent !== task.uid && uids.has(parent)) {
        const cur = childrenMap.get(parent) ?? [];
        cur.push(task);
        childrenMap.set(parent, cur);
      } else {
        roots.push(task);
      }
    }

    const rendered = new Set<string>();
    function taskListItemFromTask(entry: TaskType): React.ReactNode {
      const uid = entry.uid;
      rendered.add(uid);
      const children = (childrenMap.get(uid) ?? []).filter((x) => !rendered.has(x.uid)).sort(sortFunction);
      const collapsedHere = children.length > 0 && collapsed.has(`${entry.collectionUid}|${uid}`);

      return (
        <TaskListItem
          key={`${entry.collectionUid}|${entry.itemUid}`}
          entry={entry}
          selected={selected === `${entry.collectionUid}|${entry.itemUid}`}
          nestedItems={collapsedHere ? undefined : children.map(taskListItemFromTask)}
          hasChildren={children.length > 0}
          collapsed={collapsedHere}
          onToggleCollapsed={toggleCollapsed}
          progress={progress.get(`${entry.collectionUid}|${uid}`)}
          onClick={onItemClick}
          onToggleComplete={handleToggleComplete}
          onAddSubtask={writableCollections.has(entry.collectionUid!) ? onAddSubtask : undefined}
          onChange={writableCollections.has(entry.collectionUid!) ? handleChange : undefined}
        />
      );
    }

    return roots.sort(sortFunction).map(taskListItemFromTask);
  }

  const groups = searchTerm ? null : groupTasks(entries, activeFilter);

  const counted = props.entries.filter((x) => !x.finished && (showHidden || !x.hidden));
  const sidebar = <Sidebar tasks={counted} collections={props.collections} />;

  let title = "All tasks";
  let titleColor: string | undefined;
  const quickAddDefaults: QuickAddDefaults = {};
  if (activeFilter?.startsWith(COLLECTION_PREFIX)) {
    const col = props.collections.find((x) => `${COLLECTION_PREFIX}${x.collection.uid}` === activeFilter)!;
    title = col.metadata.name || "Untitled list";
    titleColor = col.metadata.color || defaultColor;
    if (writableCollections.has(col.collection.uid)) {
      quickAddDefaults.collectionUid = col.collection.uid;
    }
  } else if (activeFilter?.startsWith(TAG_PREFIX)) {
    title = `#${activeFilter.slice(TAG_PREFIX.length)}`;
    quickAddDefaults.tags = [activeFilter.slice(TAG_PREFIX.length)];
  } else if (activeFilter === "today") {
    title = "Today";
    quickAddDefaults.dueToday = true;
  } else if (activeFilter === "upcoming") {
    title = "Upcoming";
  } else if (activeFilter === "overdue") {
    title = "Overdue";
  }
  const completedInView = props.entries.filter(
    (x) => x.finished && writableCollections.has(x.collectionUid!) && matchesFilter(x, activeFilter)
  );

  async function clearCompleted() {
    setConfirmClear(false);
    try {
      await props.onDeleteTasks(completedInView);
      dispatch(
        pushMessage({
          message: `Deleted ${completedInView.length} completed ${completedInView.length === 1 ? "task" : "tasks"}`,
          severity: "success",
        })
      );
    } catch (_e) {
      dispatch(
        pushMessage({ message: "Failed to delete tasks. This may be due to a network error.", severity: "error" })
      );
    }
  }

  const quickAddCollection =
    props.collections.find((x) => x.collection.uid === quickAddDefaults.collectionUid) ??
    props.collections.find((x) => writableCollections.has(x.collection.uid));

  return (
    <>
      {wide && !sidebarHidden && (
        <aside aria-label="Lists" className="w-60 shrink-0 overflow-y-auto border-r bg-muted/40 p-3 xl:w-64">
          {sidebar}
        </aside>
      )}
      {!wide && (
        <Sheet open={sidebarSheetOpen} onOpenChange={setSidebarSheetOpen}>
          <SheetContent side="left" className="w-72 gap-0 p-0 sm:max-w-72" aria-describedby={undefined}>
            <SheetHeader className="border-b">
              <SheetTitle>Lists</SheetTitle>
            </SheetHeader>
            <div className="overflow-y-auto p-3" onClickCapture={() => setSidebarSheetOpen(false)}>
              {sidebar}
            </div>
          </SheetContent>
        </Sheet>
      )}

      <div className={cn("min-w-0 flex-1 md:overflow-y-auto", props.panelOpen && "hidden md:block")}>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-4 md:px-6">
          <Toolbar
            showCompleted={showCompleted}
            setShowCompleted={setShowCompleted}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            showHidden={showHidden}
            setShowHidden={setShowHidden}
            completedInView={completedInView.length}
            onClearCompleted={() => setConfirmClear(true)}
            sidebarVisible={wide && !sidebarHidden}
            onToggleSidebar={toggleSidebar}
            menu={props.menu}
            title={
              <h1 className="flex min-w-0 items-center gap-2.5 text-xl font-semibold">
                {titleColor && (
                  <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: titleColor }} aria-hidden />
                )}
                <span className="truncate">{title}</span>
                <span className="text-sm font-normal text-muted-foreground tabular-nums">
                  {entries.filter((x) => !x.finished).length}
                </span>
              </h1>
            }
          >
            <Button className="hidden md:inline-flex" onClick={props.onNewTask}>
              <PlusIcon />
              New task
            </Button>
          </Toolbar>

          {quickAddCollection && (
            <QuickAdd onSubmit={props.onItemSave} defaultCollection={quickAddCollection} defaults={quickAddDefaults} />
          )}

          {entries.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No tasks</p>
          ) : groups ? (
            groups.map((group) => (
              <section key={group.key} aria-labelledby={`task-group-${group.key}`} className="flex flex-col">
                <h2
                  id={`task-group-${group.key}`}
                  className={cn(
                    "flex items-baseline gap-2 border-b px-2 pt-3 pb-1.5 text-sm font-semibold",
                    group.key === "overdue" && "text-destructive"
                  )}
                >
                  {group.label}
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">{group.tasks.length}</span>
                </h2>
                <ul className="flex flex-col pt-1">{renderTree(group.tasks)}</ul>
              </section>
            ))
          ) : (
            <ul className="flex flex-col">{renderTree(entries)}</ul>
          )}
        </div>
      </div>
      <ConfirmationDialog
        title="Clear completed tasks?"
        labelOk="Delete"
        destructive
        open={confirmClear}
        onOk={clearCompleted}
        onCancel={() => setConfirmClear(false)}
      >
        {`This permanently deletes the ${completedInView.length} completed ${
          completedInView.length === 1 ? "task" : "tasks"
        } in ${title === "All tasks" ? "all lists" : title}.`}
      </ConfirmationDialog>
    </>
  );
}

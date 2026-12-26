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

import TaskListItem from "./TaskListItem";
import Sidebar from "./Sidebar";
import Toolbar from "./Toolbar";
import QuickAdd from "./QuickAdd";

import type { StoreState } from "../store";
import { formatDate } from "../helpers";
import type { CachedCollection } from "../Pim/helpers";
import { pushMessage, setSettings } from "../store/actions";
import { useAppDispatch } from "../store";
import { useMediaQuery } from "./useMediaQuery";

function sortCompleted(a: TaskType, b: TaskType) {
  return !!a.finished === !!b.finished ? 0 : a.finished ? 1 : -1;
}

function sortLastModifiedDate(aIn: TaskType, bIn: TaskType) {
  const a = aIn.lastModified?.toJSDate() ?? new Date(0);
  const b = bIn.lastModified?.toJSDate() ?? new Date(0);
  return a > b ? -1 : a < b ? 1 : 0;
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

interface PropsType {
  entries: TaskType[];
  collections: CachedCollection[];
  onItemClick: (entry: TaskType) => void;
  onAddSubtask: (entry: TaskType) => void;
  onItemSave: (item: PimType, journalUid: string, originalItem?: PimType) => Promise<void>;
  onNewTask: () => void;
  selected?: string;
  panelOpen: boolean;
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

  let entries;

  const tagPrefix = "tag:";
  if (filterBy?.startsWith(tagPrefix)) {
    const tag = filterBy.slice(tagPrefix.length);
    entries = potentialEntries.filter((x) => x.tags.includes(tag));
  } else if (filterBy === "today") {
    entries = potentialEntries.filter((x) => x.dueToday);
  } else {
    entries = potentialEntries;
  }

  const subEntriesMap = new Map<string, TaskType[]>();

  entries = entries.filter((x) => {
    const relatedTo = x.relatedTo;
    if (relatedTo) {
      const cur = subEntriesMap.get(relatedTo) ?? [];
      cur.push(x);
      subEntriesMap.set(relatedTo, cur);
      return false;
    }
    return true;
  });

  function taskListItemFromTask(entry: TaskType) {
    const uid = entry.uid;

    return (
      <TaskListItem
        key={uid}
        entry={entry}
        selected={selected === `${entry.collectionUid}|${entry.itemUid}`}
        nestedItems={subEntriesMap.get(uid)?.map(taskListItemFromTask)}
        onClick={onItemClick}
        onToggleComplete={handleToggleComplete}
        onAddSubtask={writableCollections.has(entry.collectionUid!) ? onAddSubtask : undefined}
      />
    );
  }

  const sortedEntries = entries.sort(getSortFunction(sortBy));

  const itemList = sortedEntries.map(taskListItemFromTask);

  const sidebar = <Sidebar tasks={potentialEntries} />;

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
            sidebarVisible={wide && !sidebarHidden}
            onToggleSidebar={toggleSidebar}
          >
            <Button className="hidden md:inline-flex" onClick={props.onNewTask}>
              <PlusIcon />
              New task
            </Button>
          </Toolbar>

          {props.collections?.[0] && <QuickAdd onSubmit={props.onItemSave} defaultCollection={props.collections[0]} />}

          {itemList.length > 0 ? (
            <ul className="flex flex-col">{itemList}</ul>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">No tasks</p>
          )}
        </div>
      </div>
    </>
  );
}

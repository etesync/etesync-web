import * as React from "react";
import { CalendarDaysIcon, CalendarRangeIcon, CircleAlertIcon, InboxIcon, TagIcon } from "lucide-react";

import { useSelector } from "react-redux";

import { cn } from "@/lib/utils";

import { setSettings } from "../store/actions";
import type { StoreState } from "../store";

import { type TaskType, setTaskTags } from "../pim-types";
import { useAppDispatch } from "../store";
import { type CachedCollection, defaultColor } from "../Pim/helpers";
import { COLLECTION_PREFIX, TAG_PREFIX, matchesFilter } from "./filters";

interface ListItemPropsType {
  name: string | null;
  icon: React.ReactElement;
  primaryText: string;
  amount: number;
  highlight?: boolean;
}

function SidebarListItem(props: ListItemPropsType) {
  const { name, icon, primaryText, amount, highlight } = props;
  const dispatch = useAppDispatch();
  const taskSettings = useSelector((state: StoreState) => state.settings.taskSettings);
  const selected = name === taskSettings.filterBy;

  const handleClick = () => {
    dispatch(setSettings({ taskSettings: { ...taskSettings, filterBy: name } }));
  };

  return (
    <li className="shrink-0">
      <button
        type="button"
        aria-pressed={selected}
        onClick={handleClick}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-sm whitespace-nowrap transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
          selected && "bg-accent font-medium text-accent-foreground"
        )}
      >
        <span className="flex size-4 items-center justify-center text-muted-foreground [&_svg]:size-4">{icon}</span>
        <span className="truncate">{primaryText}</span>
        <span
          className={cn(
            "ml-auto pl-2 text-xs text-muted-foreground tabular-nums",
            highlight && amount > 0 && "font-medium text-destructive"
          )}
        >
          {amount > 0 && amount}
        </span>
      </button>
    </li>
  );
}

function SectionHeading(props: { children: React.ReactNode }) {
  return (
    <li aria-hidden className="px-2 pt-4 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {props.children}
    </li>
  );
}

export default React.memo(function Sidebar(props: { tasks: TaskType[]; collections: CachedCollection[] }) {
  const { tasks, collections } = props;

  const count = (filter: string) => tasks.filter((x) => matchesFilter(x, filter)).length;

  const collectionCounts = new Map<string, number>();
  const tags = new Map<string, number>();
  for (const task of tasks) {
    collectionCounts.set(task.collectionUid!, (collectionCounts.get(task.collectionUid!) ?? 0) + 1);
    for (const tag of task.tags) {
      tags.set(tag, (tags.get(tag) ?? 0) + 1);
    }
  }
  // FIXME: ugly hack to support potential tags. Will be fixed very soon.
  setTaskTags(Array.from(tags.keys()));

  const tagsList = [...tags]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, amount]) => (
      <SidebarListItem key={tag} name={`${TAG_PREFIX}${tag}`} primaryText={tag} icon={<TagIcon />} amount={amount} />
    ));

  const sortedCollections = [...collections].sort((a, b) =>
    (a.metadata.name ?? "").localeCompare(b.metadata.name ?? "")
  );

  return (
    <ul aria-label="Task filters" className="flex flex-col gap-0.5">
      <SidebarListItem name={null} primaryText="All" icon={<InboxIcon />} amount={tasks.length} />
      <SidebarListItem name="today" primaryText="Today" icon={<CalendarDaysIcon />} amount={count("today")} />
      <SidebarListItem name="upcoming" primaryText="Upcoming" icon={<CalendarRangeIcon />} amount={count("upcoming")} />
      <SidebarListItem
        name="overdue"
        primaryText="Overdue"
        icon={<CircleAlertIcon />}
        amount={count("overdue")}
        highlight
      />

      {sortedCollections.length > 0 && <SectionHeading>Lists</SectionHeading>}
      {sortedCollections.map((col) => (
        <SidebarListItem
          key={col.collection.uid}
          name={`${COLLECTION_PREFIX}${col.collection.uid}`}
          primaryText={col.metadata.name || "Untitled list"}
          icon={
            <span
              className="size-2.5 rounded-full ring-1 ring-black/10 dark:ring-white/15"
              style={{ backgroundColor: col.metadata.color || defaultColor }}
            />
          }
          amount={collectionCounts.get(col.collection.uid) ?? 0}
        />
      ))}

      {tagsList.length > 0 && <SectionHeading>Tags</SectionHeading>}
      {tagsList}
    </ul>
  );
});

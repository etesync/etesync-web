import * as React from "react";
import { CalendarClockIcon, InboxIcon, TagIcon } from "lucide-react";

import { useSelector } from "react-redux";

import { cn } from "@/lib/utils";

import { setSettings } from "../store/actions";
import type { StoreState } from "../store";

import { type TaskType, setTaskTags } from "../pim-types";
import { useAppDispatch } from "../store";

interface ListItemPropsType {
  name: string | null;
  icon: React.ReactElement;
  primaryText: string;
  amount: number;
}

function SidebarListItem(props: ListItemPropsType) {
  const { name, icon, primaryText, amount } = props;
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
          "flex w-full items-center gap-2 rounded-full border px-3 py-1.5 text-sm whitespace-nowrap transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 md:rounded-md md:border-transparent md:px-2",
          selected && "border-primary bg-accent font-medium text-accent-foreground md:border-transparent"
        )}
      >
        <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
        <span className="truncate">{primaryText}</span>
        <span className="ml-auto pl-2 text-xs text-muted-foreground tabular-nums">{amount > 0 && amount}</span>
      </button>
    </li>
  );
}

export default React.memo(function Sidebar(props: { tasks: TaskType[] }) {
  const { tasks } = props;

  const amountDueToday = tasks.filter((x) => x.dueToday).length;

  const tags = new Map<string, number>();
  tasks.forEach((task) =>
    task.tags.forEach((tag) => {
      tags.set(tag, (tags.get(tag) ?? 0) + 1);
    })
  );
  // FIXME: ugly hack to support potential tags. Will be fixed very soon.
  setTaskTags(Array.from(tags.keys()));

  const tagsList = [...tags]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, amount]) => (
      <SidebarListItem key={tag} name={`tag:${tag}`} primaryText={tag} icon={<TagIcon />} amount={amount} />
    ));

  return (
    <ul
      aria-label="Task filters"
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-col md:gap-0.5 md:px-0"
    >
      <SidebarListItem name={null} primaryText="All" icon={<InboxIcon />} amount={tasks.length} />
      <SidebarListItem name="today" primaryText="Due today" icon={<CalendarClockIcon />} amount={amountDueToday} />

      {tagsList.length > 0 && (
        <li
          aria-hidden
          className="hidden px-2 pt-4 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase md:block"
        >
          Tags
        </li>
      )}
      {tagsList}
    </ul>
  );
});

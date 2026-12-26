// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { PencilIcon, PlusIcon, TagIcon, UsersIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

import type { ContactType } from "../pim-types";

interface ItemPropsType {
  label: string;
  icon: React.ReactNode;
  count: number;
  selected: boolean;
  onSelect: () => void;
  onEdit?: () => void;
}

function SidebarItem(props: ItemPropsType) {
  const { label, icon, count, selected, onSelect, onEdit } = props;

  return (
    <li className="relative shrink-0 md:shrink">
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex h-9 w-full items-center gap-2 rounded-full border px-3 text-left text-sm whitespace-nowrap outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 md:rounded-md md:border-transparent",
          selected && "border-primary bg-primary/15 font-medium hover:bg-primary/25 md:border-transparent",
          selected && onEdit && "pr-10 md:pr-10"
        )}
        onClick={onSelect}
      >
        <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {!(selected && onEdit) && <span className="text-xs text-muted-foreground tabular-nums">{count}</span>}
      </button>
      {selected && onEdit && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="absolute top-1/2 right-2 -translate-y-1/2"
          aria-label="Edit group"
          title="Edit group"
          onClick={onEdit}
        >
          <PencilIcon />
        </Button>
      )}
    </li>
  );
}

interface PropsType {
  groups: ContactType[];
  contactCount: number;
  filterByGroup: string | undefined;
  setFilterByGroup: (group: string | undefined) => void;
  newGroup: () => void;
  editGroup: (group: ContactType) => void;
}

export default React.memo(function Sidebar(props: PropsType) {
  const { groups, contactCount, filterByGroup, setFilterByGroup, newGroup, editGroup } = props;

  const sortedGroups = React.useMemo(() => [...groups].sort((a, b) => a.fn.localeCompare(b.fn)), [groups]);

  return (
    <nav aria-label="Address book groups" className="flex flex-col gap-1 p-2 md:p-3">
      <div className="flex items-center justify-between px-1 md:px-2">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Groups</h3>
        <Button variant="ghost" size="icon-sm" aria-label="New group" title="New group" onClick={newGroup}>
          <PlusIcon />
        </Button>
      </div>
      <ul
        aria-label="Groups"
        className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:gap-0.5 md:overflow-visible md:pb-0"
      >
        <SidebarItem
          label="All"
          icon={<UsersIcon />}
          count={contactCount}
          selected={filterByGroup === undefined}
          onSelect={() => setFilterByGroup(undefined)}
        />
        {sortedGroups.map((group) => (
          <SidebarItem
            key={group.uid}
            label={group.fn}
            icon={<TagIcon />}
            count={group.members.length}
            selected={group.uid === filterByGroup}
            onSelect={() => setFilterByGroup(group.uid)}
            onEdit={() => editGroup(group)}
          />
        ))}
      </ul>
      {sortedGroups.length === 0 && (
        <p className="hidden px-2 pt-2 text-sm text-muted-foreground md:block">No groups yet. Use + to create one.</p>
      )}
    </nav>
  );
});

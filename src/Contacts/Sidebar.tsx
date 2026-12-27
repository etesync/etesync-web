// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CakeIcon, PencilIcon, PlusIcon, TagIcon, UsersIcon } from "lucide-react";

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
  compact?: boolean;
}

function SidebarItem(props: ItemPropsType) {
  const { label, icon, count, selected, onSelect, onEdit, compact } = props;

  return (
    <li className={cn("relative", compact && "shrink-0")}>
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex h-9 w-full items-center gap-2 border px-3 text-left text-sm whitespace-nowrap outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50",
          compact ? "rounded-full" : "rounded-full border-transparent",
          selected && "bg-primary/15 font-medium hover:bg-primary/25",
          selected && (compact ? "border-primary" : "border-transparent"),
          selected && onEdit && "pr-10"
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
  /** A single scrolling row of chips, for narrow screens. */
  compact?: boolean;
  showBirthdays: boolean;
  setShowBirthdays: (show: boolean) => void;
  birthdayCount: number;
}

export default React.memo(function Sidebar(props: PropsType) {
  const { groups, contactCount, filterByGroup, newGroup, editGroup, compact, showBirthdays, setShowBirthdays } = props;

  function setFilterByGroup(group: string | undefined) {
    setShowBirthdays(false);
    props.setFilterByGroup(group);
  }

  const sortedGroups = React.useMemo(() => [...groups].sort((a, b) => a.fn.localeCompare(b.fn)), [groups]);

  return (
    <nav aria-label="Address book groups" className={cn("flex flex-col gap-1", compact ? "p-2" : "p-3")}>
      <div className={cn("flex items-center justify-between", compact ? "px-1" : "px-2")}>
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Groups</h3>
        <Button variant="ghost" size="icon-sm" aria-label="New group" title="New group" onClick={newGroup}>
          <PlusIcon />
        </Button>
      </div>
      <ul aria-label="Groups" className={cn("flex", compact ? "gap-2 overflow-x-auto pb-1" : "flex-col gap-0.5")}>
        <SidebarItem
          label="All"
          icon={<UsersIcon />}
          count={contactCount}
          selected={filterByGroup === undefined && !showBirthdays}
          onSelect={() => setFilterByGroup(undefined)}
          compact={compact}
        />
        <SidebarItem
          label="Birthdays"
          icon={<CakeIcon />}
          count={props.birthdayCount}
          selected={showBirthdays}
          onSelect={() => {
            props.setFilterByGroup(undefined);
            setShowBirthdays(true);
          }}
          compact={compact}
        />
        {sortedGroups.map((group) => (
          <SidebarItem
            key={group.uid}
            label={group.fn}
            icon={<TagIcon />}
            count={group.members.length}
            selected={group.uid === filterByGroup && !showBirthdays}
            onSelect={() => setFilterByGroup(group.uid)}
            onEdit={() => editGroup(group)}
            compact={compact}
          />
        ))}
      </ul>
      {sortedGroups.length === 0 && !compact && (
        <p className="px-2 pt-2 text-sm text-muted-foreground">No groups yet. Use + to create one.</p>
      )}
    </nav>
  );
});

// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { DownloadIcon, ListChecksIcon, TagIcon, Trash2Icon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { ContactType } from "../pim-types";

export interface GroupOption {
  group: ContactType;
  label: string;
}

interface PropsType {
  count: number;
  groups: GroupOption[];
  onClear: () => void;
  onSelectAll: () => void;
  onAddToGroup: (group: ContactType) => void;
  onDelete: () => void;
  onExport: () => void;
}

export default function SelectionBar(props: PropsType) {
  return (
    <div role="toolbar" aria-label="Selected contacts" className="flex h-9 w-full items-center gap-1">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Clear selection"
        title="Clear selection"
        onClick={props.onClear}
      >
        <XIcon />
      </Button>
      <span className="min-w-0 flex-1 truncate text-sm font-medium" aria-live="polite">
        {props.count} selected
      </span>
      <Button variant="ghost" size="icon-sm" aria-label="Select all" title="Select all" onClick={props.onSelectAll}>
        <ListChecksIcon />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Add to group" title="Add to group">
            <TagIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-80 min-w-48 overflow-y-auto">
          <DropdownMenuLabel>Add to group</DropdownMenuLabel>
          {props.groups.length === 0 && <DropdownMenuItem disabled>No groups yet</DropdownMenuItem>}
          {props.groups.map(({ group, label }) => (
            <DropdownMenuItem key={`${group.collectionUid}|${group.uid}`} onSelect={() => props.onAddToGroup(group)}>
              <TagIcon />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Export selected"
        title="Export selected as vCard"
        onClick={props.onExport}
      >
        <DownloadIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-destructive hover:text-destructive"
        aria-label="Delete selected"
        title="Delete selected"
        onClick={props.onDelete}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { SearchXIcon, UserRoundIcon, UserRoundPlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { ContactType } from "../pim-types";

import Sidebar from "./Sidebar";
import Toolbar from "./Toolbar";
import AddressBook from "./AddressBook";
import { matchContact, parseQuery } from "./search";
import BirthdayList from "./BirthdayList";
import type { UpcomingDate } from "./birthdays";
import SelectionBar, { type GroupOption } from "./SelectionBar";
import { getItemNavigationUid } from "../Pim/helpers";

interface PropsType {
  entries: ContactType[];
  selected?: string;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  filterByGroup: string | undefined;
  setFilterByGroup: (group: string | undefined) => void;
  onItemClick: (contact: ContactType) => void;
  onNewContactClick: () => void;
  onNewGroupClick: () => void;
  checked: Set<string>;
  setChecked: (checked: Set<string>) => void;
  groupOptions: GroupOption[];
  onAddCheckedToGroup: (group: ContactType) => void;
  onDeleteChecked: () => void;
  onExportChecked: () => void;
  menu?: React.ReactNode;
  showBirthdays: boolean;
  setShowBirthdays: (show: boolean) => void;
  upcoming: UpcomingDate[];
}

function EmptyState(props: { icon: React.ReactNode; title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-6">
        {props.icon}
      </span>
      <p className="font-medium">{props.title}</p>
      {props.description && <p className="max-w-xs text-sm text-muted-foreground">{props.description}</p>}
    </div>
  );
}

export default function SearchableAddressBook(props: PropsType) {
  const { entries, selected, searchQuery, setSearchQuery, filterByGroup, setFilterByGroup, onItemClick } = props;
  const { checked, setChecked } = props;

  const groups = React.useMemo(() => entries.filter((x) => x.group), [entries]);
  const contacts = React.useMemo(() => entries.filter((x) => !x.group), [entries]);
  const group = React.useMemo(() => groups.find((x) => x.uid === filterByGroup), [groups, filterByGroup]);

  const query = React.useMemo(() => parseQuery(searchQuery), [searchQuery]);
  const filterFunc = React.useMemo(() => {
    return (ent: ContactType) =>
      (!group || group.members.includes(ent.uid)) && (!query || matchContact(ent, query) !== undefined);
  }, [query, group]);

  let emptyState: React.ReactNode;
  if (searchQuery) {
    emptyState = (
      <EmptyState
        icon={<SearchXIcon />}
        title="No matching contacts"
        description={group ? `Nothing in ${group.fn} matches your search.` : "Try a different search term."}
      />
    );
  } else if (group) {
    emptyState = (
      <EmptyState
        icon={<UserRoundIcon />}
        title="This group is empty"
        description="Edit a contact to add it to this group."
      />
    );
  } else {
    emptyState = (
      <EmptyState
        icon={<UserRoundIcon />}
        title="No contacts yet"
        description="Use the New contact button to add your first contact."
      />
    );
  }

  return (
    <>
      <div className="flex items-center gap-2 border-b p-3">
        {checked.size > 0 ? (
          <SelectionBar
            count={checked.size}
            groups={props.groupOptions}
            onClear={() => setChecked(new Set())}
            onSelectAll={() =>
              setChecked(new Set([...checked, ...contacts.filter(filterFunc).map(getItemNavigationUid)]))
            }
            onAddToGroup={props.onAddCheckedToGroup}
            onDelete={props.onDeleteChecked}
            onExport={props.onExportChecked}
          />
        ) : (
          <Toolbar
            searchTerm={searchQuery}
            setSearchTerm={(term) => {
              setSearchQuery(term);
              if (term) {
                props.setShowBirthdays(false);
              }
            }}
          />
        )}
        <Button
          size="icon"
          className="hidden shrink-0 md:inline-flex"
          aria-label="New contact"
          title="New contact"
          onClick={props.onNewContactClick}
        >
          <UserRoundPlusIcon />
        </Button>
        {props.menu}
      </div>
      <div className="shrink-0 border-b lg:hidden">
        <Sidebar
          groups={groups}
          contactCount={contacts.length}
          filterByGroup={filterByGroup}
          setFilterByGroup={setFilterByGroup}
          newGroup={props.onNewGroupClick}
          editGroup={onItemClick}
          compact
          showBirthdays={props.showBirthdays}
          setShowBirthdays={props.setShowBirthdays}
          birthdayCount={props.upcoming.length}
        />
      </div>
      <div className="min-h-0 flex-1">
        {props.showBirthdays ? (
          <BirthdayList upcoming={props.upcoming} selected={selected} onItemClick={onItemClick} />
        ) : (
          <AddressBook
            entries={contacts}
            filter={filterFunc}
            query={query}
            checked={checked}
            onCheckedChange={(ids, value) => {
              const next = new Set(checked);
              for (const id of ids) {
                if (value) {
                  next.add(id);
                } else {
                  next.delete(id);
                }
              }
              setChecked(next);
            }}
            selected={selected}
            onItemClick={onItemClick}
            emptyState={emptyState}
          />
        )}
      </div>
    </>
  );
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { SearchXIcon, UserRoundIcon, UserRoundPlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { ContactType } from "../pim-types";

import Sidebar from "./Sidebar";
import Toolbar from "./Toolbar";
import AddressBook from "./AddressBook";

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

  const groups = React.useMemo(() => entries.filter((x) => x.group), [entries]);
  const contacts = React.useMemo(() => entries.filter((x) => !x.group), [entries]);
  const group = React.useMemo(() => groups.find((x) => x.uid === filterByGroup), [groups, filterByGroup]);

  const filterFunc = React.useMemo(() => {
    const query = searchQuery.toLocaleLowerCase();
    return (ent: ContactType) =>
      (!group || group.members.includes(ent.uid)) && (ent.fn ?? "").toLocaleLowerCase().includes(query);
  }, [searchQuery, group]);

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
        <Toolbar searchTerm={searchQuery} setSearchTerm={setSearchQuery} />
        <Button
          size="icon"
          className="hidden shrink-0 md:inline-flex"
          aria-label="New contact"
          title="New contact"
          onClick={props.onNewContactClick}
        >
          <UserRoundPlusIcon />
        </Button>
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
        />
      </div>
      <div className="min-h-0 flex-1">
        <AddressBook
          entries={contacts}
          filter={filterFunc}
          selected={selected}
          onItemClick={onItemClick}
          emptyState={emptyState}
        />
      </div>
    </>
  );
}

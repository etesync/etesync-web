// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { SearchXIcon, UserRoundIcon } from "lucide-react";

import type { ContactType } from "../pim-types";

import Sidebar from "./Sidebar";
import Toolbar from "./Toolbar";
import AddressBook from "./AddressBook";

interface PropsType {
  entries: ContactType[];
  onItemClick: (contact: ContactType) => void;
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
  const { entries, onItemClick, onNewGroupClick } = props;
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterByGroup, setFilterByGroup] = React.useState<string>();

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
        description="Use the + button to add your first contact."
      />
    );
  }

  return (
    <div className="flex h-[calc(100dvh-13rem)] min-h-[28rem] flex-col overflow-hidden rounded-lg border">
      <div className="border-b bg-muted/40 p-3">
        <Toolbar searchTerm={searchQuery} setSearchTerm={setSearchQuery} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="shrink-0 border-b md:w-60 md:overflow-y-auto md:border-r md:border-b-0">
          <Sidebar
            groups={groups}
            contactCount={contacts.length}
            filterByGroup={filterByGroup}
            setFilterByGroup={setFilterByGroup}
            newGroup={onNewGroupClick}
            editGroup={onItemClick}
          />
        </aside>
        <div className="min-h-0 flex-1">
          <AddressBook entries={contacts} filter={filterFunc} onItemClick={onItemClick} emptyState={emptyState} />
        </div>
      </div>
    </div>
  );
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";
import { useHistory } from "react-router-dom";
import { CalendarIcon, ChevronRightIcon, ContactIcon, ListTodoIcon, PlusIcon, type LucideIcon } from "lucide-react";

import AppBarOverride from "../widgets/AppBarOverride";
import Container from "../widgets/Container";
import ColorBox from "../widgets/ColorBox";

import { routeResolver } from "../App";
import { type CachedCollection, defaultColor } from "../Pim/helpers";
import AppBarLink from "./AppBarLink";

export const collectionGroups: { type: string; title: string; icon: LucideIcon; empty: string }[] = [
  { type: "etebase.vcard", title: "Address Books", icon: ContactIcon, empty: "No address books" },
  { type: "etebase.vevent", title: "Calendars", icon: CalendarIcon, empty: "No calendars" },
  { type: "etebase.vtodo", title: "Tasks", icon: ListTodoIcon, empty: "No task lists" },
];

export const collectionTypeNames: Record<string, string> = {
  "etebase.vcard": "Address Book",
  "etebase.vevent": "Calendar",
  "etebase.vtodo": "Task List",
};

export function collectionSupportsColor(colType: string) {
  return colType === "etebase.vevent" || colType === "etebase.vtodo";
}

function CollectionColor(props: { collection: CachedCollection }) {
  return collectionSupportsColor(props.collection.collectionType) ? (
    <ColorBox size={12} color={props.collection.metadata.color || defaultColor} />
  ) : (
    <ColorBox size={12} color="transparent" className="border border-muted-foreground/50" />
  );
}

export function CollectionGroups(props: {
  collections: CachedCollection[];
  onClick?: (collection: CachedCollection) => void;
  actions?: (collection: CachedCollection) => React.ReactNode;
  detail?: (collection: CachedCollection) => React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      {collectionGroups.map(({ type, title, icon: Icon, empty }) => {
        const collections = props.collections
          .filter((col) => col.collectionType === type)
          .sort((a, b) => (a.metadata.name ?? "").localeCompare(b.metadata.name ?? ""));
        return (
          <section key={type} className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Icon aria-hidden className="size-4" />
              <span>{title}</span>
            </h2>
            <ul className="divide-y overflow-hidden rounded-lg border">
              {collections.length > 0 ? (
                collections.map((col) => (
                  <li key={col.collection.uid}>
                    {props.actions ? (
                      <div className="flex min-h-12 w-full items-center gap-3 px-4 py-2">
                        <CollectionColor collection={col} />
                        <span className="min-w-0 flex-1 truncate">{col.metadata.name}</span>
                        {props.detail?.(col)}
                        <div className="flex shrink-0 gap-1.5">{props.actions(col)}</div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
                        onClick={() => props.onClick?.(col)}
                      >
                        <CollectionColor collection={col} />
                        <span className="min-w-0 flex-1 truncate">{col.metadata.name}</span>
                        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                      </button>
                    )}
                  </li>
                ))
              ) : (
                <li className="px-4 py-3 text-sm text-muted-foreground">{empty}</li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

interface PropsType {
  collections: CachedCollection[];
}

export default function CollectionList(props: PropsType) {
  const history = useHistory();

  return (
    <Container className="max-w-2xl">
      <AppBarOverride title="Collections">
        <AppBarLink to={routeResolver.getRoute("collections.new")} label="New">
          <PlusIcon />
        </AppBarLink>
      </AppBarOverride>
      <CollectionGroups
        collections={props.collections}
        onClick={(col) => history.push(routeResolver.getRoute("collections._id", { colUid: col.collection.uid }))}
      />
    </Container>
  );
}

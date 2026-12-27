// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import moment from "moment";
import { CakeIcon, HeartIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { Avatar } from "../widgets/Avatar";
import type { ContactType } from "../pim-types";
import { getItemNavigationUid } from "../Pim/helpers";

import type { UpcomingDate } from "./birthdays";
import { photoUrl } from "./photo";

function when(days: number) {
  if (days === 0) {
    return "Today";
  }
  if (days === 1) {
    return "Tomorrow";
  }
  return `In ${days} days`;
}

function detail(item: UpcomingDate) {
  if (item.years === undefined) {
    return item.label;
  }
  if (item.label === "Birthday") {
    return `Birthday · ${item.days === 0 ? "Turns" : "Turning"} ${item.years}`;
  }
  return `Anniversary · ${item.years} ${item.years === 1 ? "year" : "years"}`;
}

interface PropsType {
  upcoming: UpcomingDate[];
  selected?: string;
  onItemClick: (contact: ContactType) => void;
}

export default function BirthdayList(props: PropsType) {
  const format = React.useMemo(
    () => new Intl.DateTimeFormat(moment.locale(), { weekday: "short", month: "short", day: "numeric" }),
    []
  );

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 pt-4 pb-2">
        <h2 className="font-semibold">Upcoming birthdays</h2>
        <p className="text-sm text-muted-foreground">Birthdays and anniversaries in the next 30 days</p>
      </div>
      {props.upcoming.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-6">
            <CakeIcon />
          </span>
          <p className="font-medium">Nothing coming up</p>
          <p className="max-w-xs text-sm text-muted-foreground">
            No birthdays or anniversaries in the next 30 days. Add them to a contact to see them here.
          </p>
        </div>
      ) : (
        <ul aria-label="Upcoming birthdays" className="pb-4">
          {props.upcoming.map((item) => {
            const isSelected = props.selected === getItemNavigationUid(item.contact);
            return (
              <li key={`${getItemNavigationUid(item.contact)}|${item.label}`}>
                <button
                  type="button"
                  aria-current={isSelected ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
                    isSelected && "bg-primary/15 hover:bg-primary/20"
                  )}
                  onClick={() => props.onItemClick(item.contact)}
                >
                  <Avatar name={item.contact.fn} seed={item.contact.uid} src={photoUrl(item.contact)} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{item.contact.fn}</span>
                    <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                      {item.label === "Birthday" ? (
                        <CakeIcon className="size-3.5 shrink-0" aria-hidden />
                      ) : (
                        <HeartIcon className="size-3.5 shrink-0" aria-hidden />
                      )}
                      {detail(item)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end text-right">
                    <span
                      className={cn(
                        "text-sm",
                        item.days === 0 ? "rounded-full bg-primary px-2 font-medium text-primary-foreground" : ""
                      )}
                    >
                      {when(item.days)}
                    </span>
                    <span className="text-xs text-muted-foreground">{format.format(item.next)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

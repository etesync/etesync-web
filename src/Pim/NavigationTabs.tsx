// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { useHistory } from "react-router";

import { cn } from "@/lib/utils";
import { routeResolver } from "../App";

export type TabValue = "contacts" | "events" | "tasks";

interface PropsType {
  value: TabValue;
}

const tabs: { title: string; value: TabValue }[] = [
  { title: "Address Book", value: "contacts" },
  { title: "Calendar", value: "events" },
  { title: "Tasks", value: "tasks" },
];

export default function PimNavigationTabs(props: PropsType) {
  const history = useHistory();

  return (
    <div role="tablist" className="flex bg-header text-header-foreground">
      {tabs.map((tab) => {
        const selected = tab.value === props.value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cn(
              "flex-1 border-b-2 px-4 py-3 text-sm font-medium tracking-wide uppercase transition-colors outline-none focus-visible:bg-black/5",
              selected ? "border-current" : "border-transparent opacity-70 hover:opacity-100"
            )}
            onClick={() => history.push(routeResolver.getRoute(`pim.${tab.value}`))}
          >
            {tab.title}
          </button>
        );
      })}
    </div>
  );
}

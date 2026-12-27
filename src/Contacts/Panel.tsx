// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";
import { ArrowLeftIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

interface PropsType {
  label: string;
  title?: React.ReactNode;
  actions?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}

export default function ContactPanel(props: PropsType) {
  return (
    <section aria-label={props.label} className="flex min-h-0 min-w-0 flex-1 flex-col bg-card text-card-foreground">
      <div className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
        <Button variant="ghost" size="icon-sm" aria-label="Close" title="Close" onClick={props.onClose}>
          <ArrowLeftIcon className="md:hidden" />
          <XIcon className="hidden md:block" />
        </Button>
        <div className="min-w-0 flex-1 truncate px-1 text-sm text-muted-foreground">{props.title}</div>
        {props.actions}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{props.children}</div>
    </section>
  );
}

export function EmptyPanel(props: { icon: React.ReactNode; title: string; description?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 bg-card px-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-7">
        {props.icon}
      </span>
      <p className="font-medium">{props.title}</p>
      {props.description && <p className="max-w-xs text-sm text-muted-foreground">{props.description}</p>}
    </div>
  );
}

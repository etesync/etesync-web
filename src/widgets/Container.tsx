// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";

import { cn } from "@/lib/utils";

export default function Container(props: {
  style?: React.CSSProperties;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-5xl sm:px-4 sm:py-8", props.className)} style={props.style}>
      <div className="flex flex-col gap-4 bg-card p-4 text-card-foreground sm:rounded-xl sm:border sm:p-6 sm:shadow-sm">
        {props.children}
      </div>
    </div>
  );
}

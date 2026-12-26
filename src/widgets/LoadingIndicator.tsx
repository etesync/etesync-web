// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { Loader2Icon } from "lucide-react";

import { cn } from "@/lib/utils";

export default function LoadingIndicator(props: { style?: React.CSSProperties; className?: string; size?: number }) {
  return (
    <Loader2Icon
      role="progressbar"
      aria-label="Loading"
      className={cn("animate-spin text-primary", props.className)}
      style={props.style}
      size={props.size ?? 48}
    />
  );
}

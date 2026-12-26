// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { XIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export interface PropsType {
  open: boolean;
  children: React.ReactNode;
  onClose?: () => void;
  severity?: "error" | "info" | "success" | "warning";
  autoHideDuration?: number;
}

const severityClass = {
  error: "bg-destructive text-white",
  warning: "bg-primary text-primary-foreground",
  success: "bg-emerald-600 text-white",
  info: "bg-foreground text-background",
};

export default function Toast(props: PropsType) {
  const { open, children, onClose, severity = "info", autoHideDuration } = props;

  React.useEffect(() => {
    if (!open || !autoHideDuration || !onClose) {
      return undefined;
    }
    const id = setTimeout(onClose, autoHideDuration);
    return () => clearTimeout(id);
  }, [open, autoHideDuration, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="alert"
      className={cn(
        "fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3 rounded-lg px-4 py-3 text-sm shadow-lg",
        severityClass[severity]
      )}
    >
      <div className="flex-1">{children}</div>
      {onClose && (
        <button type="button" aria-label="Close" className="rounded p-1 opacity-80 hover:opacity-100" onClick={onClose}>
          <XIcon className="size-4" />
        </button>
      )}
    </div>
  );
}

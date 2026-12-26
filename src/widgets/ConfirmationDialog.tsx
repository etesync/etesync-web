// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface PropsType {
  title: React.ReactNode;
  open: boolean;
  children?: React.ReactNode;
  onCancel: () => void;
  onOk: (() => void) | ((...args: any[]) => unknown);
  labelOk?: string;
  destructive?: boolean;
}

export default function ConfirmationDialog(props: PropsType) {
  const { title, open, children, onCancel, onOk, labelOk, destructive } = props;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <DialogContent showCloseButton={false} aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="text-sm">{children}</div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={onOk}>
            {labelOk || "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

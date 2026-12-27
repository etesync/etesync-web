// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CircleAlertIcon, FolderInputIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import type { ContactType } from "../pim-types";

interface PropsType {
  contact: ContactType | undefined;
  targets: { uid: string; name: string }[];
  groups: ContactType[];
  onCancel: () => void;
  onMove: (contact: ContactType, collectionUid: string) => Promise<void>;
}

export default function MoveDialog(props: PropsType) {
  const { contact, targets, groups } = props;
  const [target, setTarget] = React.useState<string>();
  const [moving, setMoving] = React.useState(false);
  const [error, setError] = React.useState<string>();

  React.useEffect(() => {
    setTarget(targets[0]?.uid);
    setMoving(false);
    setError(undefined);
  }, [contact]);

  async function move() {
    if (!contact || !target) {
      return;
    }
    setMoving(true);
    setError(undefined);
    try {
      await props.onMove(contact, target);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setMoving(false);
    }
  }

  return (
    <Dialog open={!!contact} onOpenChange={(open) => !open && !moving && props.onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move to another address book</DialogTitle>
          <DialogDescription>Choose where to move {contact?.fn || "this contact"}.</DialogDescription>
        </DialogHeader>
        <RadioGroup value={target} onValueChange={setTarget} aria-label="Address book" className="gap-1">
          {targets.map((x) => (
            <Label
              key={x.uid}
              htmlFor={`move-${x.uid}`}
              className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 font-normal hover:bg-accent has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/10"
            >
              <RadioGroupItem id={`move-${x.uid}`} value={x.uid} />
              {x.name}
            </Label>
          ))}
        </RadioGroup>
        {groups.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Groups belong to their address book, so the contact will be removed from{" "}
            {groups.map((g) => `“${g.fn}”`).join(", ")}.
          </p>
        )}
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>Could not move the contact: {error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={moving} onClick={props.onCancel}>
            Cancel
          </Button>
          <Button disabled={!target || moving} onClick={move}>
            <FolderInputIcon />
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

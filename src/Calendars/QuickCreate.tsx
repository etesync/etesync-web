// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { ClockIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import type { CachedCollection } from "../Pim/helpers";
import type { AnchorRect } from "./Event";
import { collectionColor, formatSlot, useIsPhone } from "./helpers";

export interface Slot {
  start: Date;
  end: Date;
  allDay: boolean;
  anchor: AnchorRect;
}

interface PropsType {
  slot: Slot;
  collections: CachedCollection[];
  collectionUid: string;
  onCollectionChange: (uid: string) => void;
  onSave: (title: string) => Promise<void>;
  onMoreOptions: (title: string) => void;
  onClose: () => void;
}

export function CollectionSelect(props: {
  id?: string;
  collections: CachedCollection[];
  value: string;
  onChange: (uid: string) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <Select value={props.value} onValueChange={props.onChange} disabled={props.disabled}>
      <SelectTrigger
        id={props.id}
        aria-label={props["aria-label"]}
        aria-labelledby={props["aria-labelledby"]}
        className={props.className}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {props.collections.map((x) => (
          <SelectItem key={x.collection.uid} value={x.collection.uid}>
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: collectionColor(x) }} />
            {x.metadata.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function QuickCreate(props: PropsType) {
  const { slot, collections, collectionUid } = props;
  const [title, setTitle] = React.useState("");
  const isPhone = useIsPhone();
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const virtualRef = React.useMemo(
    () => ({
      current: {
        getBoundingClientRect: () =>
          document.querySelector(".etesync-draft-event")?.getBoundingClientRect() ?? DOMRect.fromRect(slot.anchor),
      },
    }),
    [slot.anchor]
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      await props.onSave(title.trim());
    } catch (e) {
      setError(`Could not save event: ${e instanceof Error ? e.message : e}`);
      setSaving(false);
    }
  }

  const form = (sheet: boolean) => (
    <form className="flex flex-col gap-3" onSubmit={onSubmit}>
      <div className="-mt-1 -mr-1 flex items-center justify-between">
        {sheet ? (
          <SheetTitle className="text-sm font-medium text-muted-foreground">New event</SheetTitle>
        ) : (
          <span className="text-sm font-medium text-muted-foreground">New event</span>
        )}
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Close" onClick={props.onClose}>
          <XIcon />
        </Button>
      </div>
      <Input
        autoFocus
        aria-label="Title"
        placeholder="Add title"
        className="h-10 text-base font-medium"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <p className="flex items-center gap-2 text-sm">
        <ClockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        {formatSlot(slot.start, slot.end, slot.allDay)}
      </p>
      <CollectionSelect
        aria-label="Calendar"
        collections={collections}
        value={collectionUid}
        onChange={props.onCollectionChange}
        className="w-full"
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={() => props.onMoreOptions(title)}>
          More options
        </Button>
        <Button type="submit" disabled={saving}>
          Save
        </Button>
      </div>
    </form>
  );

  if (isPhone) {
    return (
      <Sheet open onOpenChange={(open) => !open && props.onClose()}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          aria-describedby={undefined}
          className="rounded-t-xl p-4 pb-6"
        >
          {form(true)}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open onOpenChange={(open) => !open && props.onClose()}>
      <PopoverAnchor virtualRef={virtualRef} />
      <PopoverContent
        side="right"
        align="start"
        collisionPadding={12}
        aria-label="New event"
        className="w-80 p-4"
        onInteractOutside={(e) => {
          const target = e.target as Element | null;
          if (target?.closest?.("[data-radix-popper-content-wrapper], [role=listbox]")) {
            e.preventDefault();
          }
        }}
      >
        {form(false)}
      </PopoverContent>
    </Popover>
  );
}

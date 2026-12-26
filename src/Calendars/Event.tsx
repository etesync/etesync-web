// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import {
  CalendarIcon,
  ClockIcon,
  CopyIcon,
  HistoryIcon,
  MapPinIcon,
  PencilIcon,
  RepeatIcon,
  TextIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import ConfirmationDialog from "../widgets/ConfirmationDialog";
import { formatDateRange, formatOurTimezoneOffset } from "../helpers";
import type { EventType } from "../pim-types";
import type { CachedCollection } from "../Pim/helpers";
import { collectionColor, useIsPhone } from "./helpers";
import { describeRRule, rruleOptionsFromRecur } from "./recurrence";

export interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PropsType {
  item: EventType;
  collection: CachedCollection;
  readOnly: boolean;
  anchor?: AnchorRect;
  onClose: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => Promise<void>;
  onHistory: () => void;
}

function DetailRow(props: { icon: React.ElementType; label: string; children: React.ReactNode }) {
  const Icon = props.icon;
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label={props.label} role="img" />
      <div className="min-w-0 flex-1 text-sm">{props.children}</div>
    </div>
  );
}

function EventDetails(props: {
  item: EventType;
  collection: CachedCollection;
  titleId: string;
  Title: React.ElementType;
}) {
  const { item, collection, Title } = props;
  const color = collectionColor(collection);
  const rrule = item.isRecurring() ? item.rrule : null;
  const attendees = item.attendees.map(
    (x) =>
      x
        .getFirstValue()
        ?.toString()
        .replace(/^mailto:/i, "") ?? ""
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3">
        <span className="mt-1.5 size-3.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
        <Title
          id={typeof Title === "string" ? props.titleId : undefined}
          className="min-w-0 text-xl leading-snug font-semibold break-words"
        >
          {item.summary || "(No title)"}
        </Title>
      </div>
      <DetailRow icon={ClockIcon} label="When">
        <p>
          {formatDateRange(item.startDate, item.endDate)}
          {item.timezone && <span className="text-muted-foreground"> ({formatOurTimezoneOffset()})</span>}
        </p>
        {rrule && (
          <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
            <RepeatIcon className="size-3.5" aria-hidden />
            {describeRRule(rruleOptionsFromRecur(rrule), item.startDate.toJSDate())}
          </p>
        )}
      </DetailRow>
      <DetailRow icon={CalendarIcon} label="Calendar">
        {collection.metadata.name}
      </DetailRow>
      {item.location && (
        <DetailRow icon={MapPinIcon} label="Location">
          <p className="break-words">{item.location}</p>
        </DetailRow>
      )}
      {item.description && (
        <DetailRow icon={TextIcon} label="Description">
          <p className="max-h-60 overflow-y-auto break-words whitespace-pre-wrap">{item.description}</p>
        </DetailRow>
      )}
      {attendees.length > 0 && (
        <DetailRow icon={UsersIcon} label="Attendees">
          <ul className="flex flex-wrap gap-1.5">
            {attendees.map((attendee, idx) => (
              <li key={idx} className="rounded-full bg-muted px-2.5 py-0.5 break-all">
                {attendee}
              </li>
            ))}
          </ul>
        </DetailRow>
      )}
    </div>
  );
}

export default function EventPreview(props: PropsType) {
  const { item, collection, readOnly, anchor, onClose } = props;
  const isPhone = useIsPhone();
  const titleId = React.useId();
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const virtualRef = React.useMemo(
    () => ({
      current: {
        getBoundingClientRect: () =>
          DOMRect.fromRect(anchor ? anchor : { x: window.innerWidth / 2, y: window.innerHeight / 3 }),
      },
    }),
    [anchor]
  );

  const actions = (
    <div className="flex items-center gap-0.5">
      {!readOnly && (
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Edit" title="Edit" onClick={props.onEdit}>
          <PencilIcon />
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Duplicate"
        title="Duplicate"
        onClick={props.onDuplicate}
      >
        <CopyIcon />
      </Button>
      {!readOnly && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Delete"
          title="Delete"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2Icon />
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Change History"
        title="Change History"
        onClick={props.onHistory}
      >
        <HistoryIcon />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Close" title="Close" onClick={onClose}>
        <XIcon />
      </Button>
    </div>
  );

  const body = (Title: React.ElementType) => (
    <>
      <div className="-mt-1 -mr-1 flex justify-end">{actions}</div>
      <EventDetails item={item} collection={collection} titleId={titleId} Title={Title} />
    </>
  );

  const confirmation = (
    <ConfirmationDialog
      title="Delete Confirmation"
      labelOk="Delete"
      destructive
      open={confirmDelete}
      onOk={async () => {
        setConfirmDelete(false);
        await props.onDelete();
      }}
      onCancel={() => setConfirmDelete(false)}
    >
      Are you sure you would like to delete this event?
    </ConfirmationDialog>
  );

  function onOpenChange(open: boolean) {
    if (!open && !confirmDelete) {
      onClose();
    }
  }

  if (isPhone) {
    return (
      <>
        <Sheet open onOpenChange={onOpenChange}>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            aria-describedby={undefined}
            className="max-h-[85vh] gap-0 overflow-y-auto rounded-t-xl p-4 pb-6"
          >
            {body(SheetTitle)}
          </SheetContent>
        </Sheet>
        {confirmation}
      </>
    );
  }

  if (!anchor) {
    return (
      <>
        <Dialog open onOpenChange={onOpenChange}>
          <DialogContent showCloseButton={false} aria-describedby={undefined} className="gap-0 p-4 sm:max-w-md">
            {body(DialogTitle)}
          </DialogContent>
        </Dialog>
        {confirmation}
      </>
    );
  }

  return (
    <>
      <Popover open onOpenChange={onOpenChange}>
        <PopoverAnchor virtualRef={virtualRef} />
        <PopoverContent
          side="right"
          align="start"
          collisionPadding={12}
          aria-labelledby={titleId}
          className={cn("max-h-(--radix-popover-content-available-height) w-96 overflow-y-auto p-4")}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            const target = e.target as Element | null;
            if (confirmDelete || target?.closest?.(".rbc-event")) {
              e.preventDefault();
            }
          }}
        >
          {body("h2")}
        </PopoverContent>
      </Popover>
      {confirmation}
    </>
  );
}

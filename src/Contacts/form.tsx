// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";
import { SaveIcon, Trash2Icon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import type { CachedCollection } from "../Pim/helpers";

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function FormSection(props: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t pt-5 first:border-t-0 first:pt-0">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{props.title}</h3>
        {props.action}
      </div>
      {props.children}
    </section>
  );
}

export function CollectionSelect(props: {
  id: string;
  collections: CachedCollection[];
  value: string;
  disabled?: boolean;
  onChange: (collectionUid: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={props.id}>Saving to</Label>
      <Select value={props.value} onValueChange={props.onChange} disabled={props.disabled}>
        <SelectTrigger id={props.id} className="w-full sm:max-w-sm">
          <SelectValue placeholder="Choose an address book" />
        </SelectTrigger>
        <SelectContent>
          {props.collections.map((x) => (
            <SelectItem key={x.collection.uid} value={x.collection.uid}>
              {x.metadata.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function FormActions(props: {
  onCancel: () => void;
  onDelete?: () => void;
  saveDisabled?: boolean;
  saving?: boolean;
  dirty?: boolean;
}) {
  return (
    <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t bg-card/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:px-6">
      {props.onDelete && (
        <Button type="button" variant="destructive" className="mr-auto" onClick={props.onDelete}>
          <Trash2Icon />
          Delete
        </Button>
      )}
      {props.dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
      <Button type="button" variant="outline" onClick={props.onCancel}>
        <XIcon />
        Cancel
      </Button>
      <Button type="submit" disabled={props.saveDisabled || props.saving}>
        <SaveIcon />
        Save
      </Button>
    </div>
  );
}

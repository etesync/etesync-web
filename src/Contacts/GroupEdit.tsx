// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import ConfirmationDialog from "../widgets/ConfirmationDialog";

import type { CachedCollection } from "../Pim/helpers";

import * as uuid from "uuid";
import ICAL from "ical.js";

import { ContactType } from "../pim-types";

import type { History } from "history";

import { CollectionSelect, errorMessage, FormActions } from "./form";

interface PropsType {
  collections: CachedCollection[];
  initialCollection?: string;
  item?: ContactType;
  onSave: (contact: ContactType, collectionUid: string, originalContact?: ContactType) => Promise<void>;
  onDelete: (contact: ContactType, collectionUid: string) => void;
  onCancel: () => void;
  history: History<any>;
  allGroups: ContactType[];
}

function groupNames(allGroups: ContactType[], collectionUid: string) {
  return new Set(allGroups.filter((group) => group.collectionUid === collectionUid).map((group) => group.fn));
}

export default function GroupEdit(props: PropsType) {
  const { item, collections, allGroups } = props;

  const [uid] = React.useState(() => item?.uid ?? uuid.v4());
  const [fn, setFn] = React.useState(() => item?.fn ?? "");
  const [collectionUid, setCollectionUid] = React.useState(
    () => props.initialCollection ?? collections[0]?.collection.uid ?? ""
  );
  const [showError, setShowError] = React.useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string>();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) {
      return;
    }

    const nameUsed = groupNames(allGroups, collectionUid).has(fn);
    if (nameUsed && (!item || fn !== item.fn)) {
      setShowError(true);
      return;
    }

    const group = item ? item.clone() : new ContactType(new ICAL.Component(["vcard", [], []]));

    const comp = group.comp;
    comp.updatePropertyWithValue("prodid", "-//iCal.js EteSync Web");
    comp.updatePropertyWithValue("version", "4.0");
    comp.updatePropertyWithValue("uid", uid);
    comp.updatePropertyWithValue("rev", ICAL.Time.now());
    comp.updatePropertyWithValue("kind", "group");
    comp.updatePropertyWithValue("fn", fn.trim());

    setSaving(true);
    setSaveError(undefined);
    try {
      await props.onSave(group, collectionUid, item);
    } catch (err) {
      setSaveError(`Could not save the group: ${errorMessage(err)}`);
      setSaving(false);
      return;
    }
    props.history.goBack();
  }

  return (
    <>
      <h2 className="text-2xl font-semibold">{item ? "Edit Group" : "New Group"}</h2>
      <form className="flex flex-col gap-5" onSubmit={onSubmit}>
        <CollectionSelect
          id="group-collection"
          collections={collections}
          value={collectionUid}
          disabled={item !== undefined}
          onChange={setCollectionUid}
        />

        <div className="flex flex-col gap-2">
          <Label htmlFor="group-name">Name</Label>
          <Input
            id="group-name"
            className="sm:max-w-sm"
            value={fn}
            aria-invalid={showError || undefined}
            aria-describedby="group-name-help"
            onChange={(e) => setFn(e.target.value)}
          />
          <p id="group-name-help" className={showError ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            Group names must be unique
          </p>
        </div>

        {saveError && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{saveError}</AlertDescription>
          </Alert>
        )}

        <FormActions
          onCancel={props.onCancel}
          onDelete={item ? () => setShowDeleteDialog(true) : undefined}
          saveDisabled={fn.length === 0}
          saving={saving}
        />
      </form>

      <ConfirmationDialog
        title="Delete Confirmation"
        labelOk="Delete"
        destructive
        open={showDeleteDialog}
        onOk={() => props.onDelete(item!, props.initialCollection!)}
        onCancel={() => setShowDeleteDialog(false)}
      >
        Are you sure you would like to delete this group?
      </ConfirmationDialog>
    </>
  );
}

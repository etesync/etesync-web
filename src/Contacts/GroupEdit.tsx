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

import UnsavedChangesGuard from "./UnsavedChangesGuard";
import { CollectionSelect, errorMessage, FormActions } from "./form";

interface PropsType {
  collections: CachedCollection[];
  initialCollection?: string;
  item?: ContactType;
  onSave: (
    contact: ContactType,
    collectionUid: string,
    originalContact?: ContactType
  ) => Promise<ContactType | undefined>;
  onDelete: (contact: ContactType, collectionUid: string) => void;
  onClose: () => void;
  onSaved: (saved: ContactType | undefined) => void;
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
  const leaving = React.useRef(false);
  const [baseline] = React.useState(() => JSON.stringify([fn, collectionUid]));
  const dirty = JSON.stringify([fn, collectionUid]) !== baseline;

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
    let saved: ContactType | undefined;
    try {
      saved = await props.onSave(group, collectionUid, item);
    } catch (err) {
      setSaveError(`Could not save the group: ${errorMessage(err)}`);
      setSaving(false);
      return;
    }
    leaving.current = true;
    props.onSaved(saved);
  }

  return (
    <>
      <UnsavedChangesGuard
        shouldBlock={() => !leaving.current && dirty}
        message="You have changes to this group that haven't been saved."
      />
      <form className="flex min-h-full flex-col" onSubmit={onSubmit}>
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4 sm:p-6">
          <h2 className="text-2xl font-semibold">{item ? "Edit Group" : "New Group"}</h2>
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
            <p
              id="group-name-help"
              className={showError ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
            >
              Group names must be unique
            </p>
          </div>

          {saveError && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{saveError}</AlertDescription>
            </Alert>
          )}
        </div>
        <FormActions
          onCancel={props.onClose}
          onDelete={item ? () => setShowDeleteDialog(true) : undefined}
          saveDisabled={fn.length === 0}
          saving={saving}
          dirty={dirty}
        />
      </form>

      <ConfirmationDialog
        title="Delete Confirmation"
        labelOk="Delete"
        destructive
        open={showDeleteDialog}
        onOk={() => {
          leaving.current = true;
          setShowDeleteDialog(false);
          props.onDelete(item!, props.initialCollection!);
        }}
        onCancel={() => setShowDeleteDialog(false)}
      >
        Are you sure you would like to delete this group?
      </ConfirmationDialog>
    </>
  );
}

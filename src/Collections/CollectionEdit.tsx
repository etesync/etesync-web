// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { SaveIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import AppBarOverride from "../widgets/AppBarOverride";
import Container from "../widgets/Container";
import ConfirmationDialog from "../widgets/ConfirmationDialog";

import type * as Etebase from "etebase";

import ColorPicker from "../widgets/ColorPicker";
import { defaultColor } from "../Pim/helpers";
import type { CachedCollection } from "../Pim/helpers";
import { useCredentials } from "../credentials";
import { getCollectionManager } from "../etebase-helpers";
import { collectionSupportsColor, collectionTypeNames } from "./CollectionList";

interface PropsType {
  collection?: CachedCollection;
  onSave: (collection: Etebase.Collection) => void;
  onDelete: (collection: Etebase.Collection) => void;
  onCancel: () => void;
}

interface FormErrors {
  name?: string;
  color?: string;
}

export default function CollectionEdit(props: PropsType) {
  const [errors, setErrors] = React.useState<FormErrors>({});
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);
  const [colType, setColType] = React.useState("");
  const [info, setInfo] = React.useState<Etebase.ItemMetadata>();
  const [selectedColor, setSelectedColor] = React.useState("");
  const etebase = useCredentials()!;

  React.useEffect(() => {
    if (props.collection !== undefined) {
      setColType(props.collection.collectionType);
      setInfo(props.collection.metadata);
      if (props.collection.metadata.color) {
        setSelectedColor(props.collection.metadata.color);
      }
    } else {
      setColType("etebase.vcard");
      setInfo({
        name: "",
        description: "",
      });
    }
  }, [props.collection]);

  if (info === undefined) {
    return null;
  }

  async function onSubmit(e: React.FormEvent<any>) {
    e.preventDefault();
    const saveErrors: FormErrors = {};
    const fieldRequired = "This field is required!";

    const { onSave } = props;

    if (!info) {
      throw new Error("Got undefined info. Should never happen.");
    }

    const name = info.name;
    const color = selectedColor;

    if (!name) {
      saveErrors.name = fieldRequired;
    }

    if (color && !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) {
      saveErrors.color = "Must be of the form #RRGGBB or #RRGGBBAA or empty";
    }

    setErrors(saveErrors);
    if (Object.keys(saveErrors).length > 0) {
      return;
    }

    const colMgr = getCollectionManager(etebase);
    const mtime = Date.now();
    const meta = { ...info, color, mtime };
    let collection;
    if (props.collection) {
      collection = props.collection.collection;
      collection.setMeta(meta);
    } else {
      collection = await colMgr.create(colType, meta, "");
    }

    onSave(collection);
  }

  const { collection, onDelete, onCancel } = props;
  const pageTitle = collection !== undefined ? collection.metadata.name! : "New Collection";

  return (
    <>
      <AppBarOverride title={pageTitle} />
      <Container className="max-w-xl">
        <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
          <div className="grid gap-2">
            <Label htmlFor="collection-type">Collection type</Label>
            <Select value={colType} onValueChange={setColType} disabled={collection !== undefined}>
              <SelectTrigger id="collection-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.keys(collectionTypeNames).map((x) => (
                  <SelectItem key={x} value={x}>
                    {collectionTypeNames[x]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="collection-name">Name of this collection</Label>
            <Input
              id="collection-name"
              name="name"
              value={info.name}
              aria-invalid={!!errors.name || undefined}
              aria-describedby={errors.name ? "collection-name-error" : undefined}
              onChange={(event) => setInfo({ ...info, name: event.target.value })}
            />
            {errors.name && (
              <p id="collection-name-error" className="text-sm text-destructive">
                {errors.name}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="collection-description">Description (optional)</Label>
            <Input
              id="collection-description"
              name="description"
              value={info.description}
              onChange={(event) => setInfo({ ...info, description: event.target.value })}
            />
          </div>
          {collectionSupportsColor(colType) && (
            <ColorPicker
              defaultColor={defaultColor}
              color={selectedColor}
              onChange={(color: string) => setSelectedColor(color)}
              error={errors.color}
            />
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit">
              <SaveIcon />
              Save
            </Button>
          </div>
        </form>

        {collection && (
          <section className="mt-4 flex flex-col gap-3 rounded-lg border border-destructive/40 p-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <h2 className="font-semibold text-destructive">Danger zone</h2>
              <p className="text-sm text-muted-foreground">
                Deleting this collection permanently removes it and all of its entries.
              </p>
            </div>
            <Button type="button" variant="destructive" onClick={() => setShowDeleteDialog(true)}>
              <Trash2Icon />
              Delete collection
            </Button>
          </section>
        )}
      </Container>
      <ConfirmationDialog
        title="Delete collection"
        labelOk="Delete"
        destructive
        open={showDeleteDialog}
        onOk={() => onDelete(collection!.collection)}
        onCancel={() => setShowDeleteDialog(false)}
      >
        Are you sure you would like to delete this collection?
      </ConfirmationDialog>
    </>
  );
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { CircleCheckIcon, UploadIcon } from "lucide-react";
import { useDropzone } from "react-dropzone";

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
import { cn } from "@/lib/utils";

import LoadingIndicator from "../widgets/LoadingIndicator";

import { arrayToChunkIterator } from "../helpers";

import * as uuid from "uuid";
import ICAL from "ical.js";
import { ContactType, EventType, TaskType, type PimType } from "../pim-types";
import { useCredentials } from "../credentials";
import type { CachedCollection } from "../Pim/helpers";
import { getCollectionManager } from "../etebase-helpers";
import { useAsyncDispatch } from "../store";
import { itemBatch } from "../store/actions";

const CHUNK_SIZE = 40;

interface PropsType {
  collection: CachedCollection;
  open: boolean;
  onClose?: () => void;
}

export default function ImportDialog(props: PropsType) {
  const etebase = useCredentials()!;
  const dispatch = useAsyncDispatch();
  const [loading, setLoading] = React.useState(false);
  const [itemsProcessed, setItemsProccessed] = React.useState<number>();
  const [error, setError] = React.useState<string>();

  function onFileDropCommon(
    itemsCreator: (fileText: string) => PimType[],
    acceptedFiles: File[],
    rejectedFiles: File[]
  ) {
    const reader = new FileReader();
    setError(undefined);

    reader.onabort = () => {
      setLoading(false);
      console.error("Import Aborted");
      setError("File reading was aborted.");
    };
    reader.onerror = (e) => {
      setLoading(false);
      console.error(e);
      setError("File reading has failed.");
    };
    reader.onload = async () => {
      try {
        const fileText = reader.result as string;
        const items = itemsCreator(fileText);

        const { collection } = props.collection;
        const colMgr = getCollectionManager(etebase);
        const itemMgr = colMgr.getItemManager(collection);

        const eteItems = [];
        for (const item of items) {
          const mtime = Date.now();
          const meta = {
            mtime,
            name: item.uid,
          };
          const content = item.toIcal();

          const eteItem = await itemMgr.create(meta, content);
          eteItems.push(eteItem);
        }

        const chunks = arrayToChunkIterator(eteItems, CHUNK_SIZE);
        for (const chunk of chunks) {
          await dispatch(itemBatch(collection, itemMgr, chunk));
        }

        setItemsProccessed(items.length);
      } catch (e) {
        console.error(e);
        setError(`An error has occurred, please contact developers: ${e.message ?? e}`);
      } finally {
        setLoading(false);
      }
    };

    if (acceptedFiles.length > 0) {
      setLoading(true);
      acceptedFiles.forEach((file) => {
        reader.readAsText(file);
      });
    } else {
      setError("Failed importing file. Is the file type supported?");
      console.log("Failed importing files. Rejected:", rejectedFiles);
    }
  }

  function onFileDropContact(acceptedFiles: File[], rejectedFiles: File[]) {
    const itemsCreator = (fileText: string) => {
      const parsed = ICAL.parse(fileText) as unknown[];
      const vcards = (typeof parsed[0] === "string" ? [parsed] : parsed) as unknown[][];
      return vcards.map((comp) => {
        const ret = new ContactType(new ICAL.Component(comp));
        if (!ret.uid) {
          ret.uid = uuid.v4();
        }
        return ret;
      });
    };

    onFileDropCommon(itemsCreator, acceptedFiles, rejectedFiles);
  }

  function onFileDropEvent(acceptedFiles: File[], rejectedFiles: File[]) {
    const itemsCreator = (fileText: string) => {
      const calendarComp = new ICAL.Component(ICAL.parse(fileText));
      return calendarComp.getAllSubcomponents("vevent").map((comp) => {
        const ret = new EventType(comp);
        if (!ret.uid) {
          ret.uid = uuid.v4();
        }
        return ret;
      });
    };

    onFileDropCommon(itemsCreator, acceptedFiles, rejectedFiles);
  }

  function onFileDropTask(acceptedFiles: File[], rejectedFiles: File[]) {
    const itemsCreator = (fileText: string) => {
      const calendarComp = new ICAL.Component(ICAL.parse(fileText));
      return calendarComp.getAllSubcomponents("vtodo").map((comp) => {
        const ret = new TaskType(comp);
        if (!ret.uid) {
          ret.uid = uuid.v4();
        }
        return ret;
      });
    };

    onFileDropCommon(itemsCreator, acceptedFiles, rejectedFiles);
  }

  function onClose() {
    if (loading) {
      return;
    }

    if (props.onClose) {
      props.onClose();
    }
  }

  const { collectionType, metadata } = props.collection;
  let acceptTypes: string[] = [];
  let dropFunction: ((acceptedFiles: File[], rejectedFiles: File[]) => void) | undefined;

  if (collectionType === "etebase.vcard") {
    acceptTypes = ["text/vcard", "text/directory", "text/x-vcard", ".vcf"];
    dropFunction = onFileDropContact;
  } else if (collectionType === "etebase.vevent") {
    acceptTypes = ["text/calendar", ".ics", ".ical"];
    dropFunction = onFileDropEvent;
  } else if (collectionType === "etebase.vtodo") {
    acceptTypes = ["text/calendar", ".ics", ".ical"];
    dropFunction = onFileDropTask;
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: dropFunction,
    multiple: false,
    accept: acceptTypes,
    disabled: loading,
  });

  let content: React.ReactNode;
  if (itemsProcessed !== undefined) {
    content = (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <CircleCheckIcon className="size-10 text-emerald-600" />
        <p>Imported {itemsProcessed} items.</p>
      </div>
    );
  } else if (loading) {
    content = (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <LoadingIndicator />
        <p className="text-sm text-muted-foreground">Importing…</p>
      </div>
    );
  } else {
    content = (
      <div
        {...getRootProps()}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed px-6 py-10 text-center outline-none transition-colors hover:border-primary hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
          isDragActive && "border-primary bg-accent"
        )}
      >
        <input {...getInputProps()} />
        <UploadIcon className="size-8 text-muted-foreground" />
        <p className="text-sm">
          To import entries from a file, drag 'n' drop it here, or click to open the file selector.
        </p>
        <p className="text-xs text-muted-foreground">
          Supported files: {acceptTypes.filter((x) => x.startsWith(".")).join(", ")}
        </p>
      </div>
    );
  }

  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Import entries</DialogTitle>
          <DialogDescription>Import entries from a file into {metadata.name}.</DialogDescription>
        </DialogHeader>
        {content}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={loading} onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

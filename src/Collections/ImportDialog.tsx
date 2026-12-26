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
import { appendError, itemBatch } from "../store/actions";

const CHUNK_SIZE = 40;

interface ImportCandidate {
  label: string;
  create: () => PimType;
}

interface PropsType {
  collection: CachedCollection;
  open: boolean;
  onClose?: () => void;
}

export default function ImportDialog(props: PropsType) {
  const etebase = useCredentials()!;
  const dispatch = useAsyncDispatch();
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<{ imported: number; skipped: number; problems: number }>();
  const [error, setError] = React.useState<string>();

  function onFileDropCommon(
    itemsCreator: (fileText: string) => ImportCandidate[],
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
        const candidates = itemsCreator(fileText);

        const { collection } = props.collection;
        const colMgr = getCollectionManager(etebase);
        const itemMgr = colMgr.getItemManager(collection);

        const eteItems = [];
        const problems: Error[] = [];
        let skipped = 0;
        for (const candidate of candidates) {
          let item: PimType;
          let content: string;
          try {
            item = candidate.create();
            content = item.toIcal();
          } catch (e) {
            skipped++;
            problems.push(new Error(`Import: skipped ${candidate.label}: ${e instanceof Error ? e.message : e}`));
            continue;
          }
          if (item.parseErrors?.length) {
            problems.push(new Error(`Import: ${candidate.label}: ${item.parseErrors.join("; ")}`));
          }

          const meta = {
            mtime: Date.now(),
            name: item.uid,
          };
          eteItems.push(await itemMgr.create(meta, content));
        }

        const chunks = arrayToChunkIterator(eteItems, CHUNK_SIZE);
        for (const chunk of chunks) {
          await dispatch(itemBatch(collection, itemMgr, chunk));
        }

        if (problems.length > 0) {
          dispatch(appendError(problems));
        }
        setResult({ imported: eteItems.length, skipped, problems: problems.length });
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
      return vcards.map((comp, index) => ({
        label: `contact #${index + 1}`,
        create: () => {
          const ret = new ContactType(new ICAL.Component(comp));
          if (!ret.uid) {
            ret.uid = uuid.v4();
          }
          return ret;
        },
      }));
    };

    onFileDropCommon(itemsCreator, acceptedFiles, rejectedFiles);
  }

  function calendarItemsCreator(compName: "vevent" | "vtodo", fileText: string): ImportCandidate[] {
    const calendarComp = new ICAL.Component(ICAL.parse(fileText));
    return calendarComp.getAllSubcomponents(compName).map((comp, index) => {
      const summary = comp.getFirstPropertyValue("summary");
      const kind = compName === "vevent" ? "event" : "task";
      return {
        label: summary ? `${kind} "${summary}"` : `${kind} #${index + 1}`,
        create: () => {
          // Parse each item in a calendar of its own so a broken item can't affect the others.
          const vcalendar = new ICAL.Component(["vcalendar", [], [comp.toJSON()]]);
          const ret = compName === "vevent" ? EventType.fromVCalendar(vcalendar) : TaskType.fromVCalendar(vcalendar);
          if (compName === "vevent" && !ret.startDate) {
            throw new Error(ret.parseErrors?.join("; ") || "missing a start date");
          }
          if (!ret.uid) {
            ret.uid = uuid.v4();
          }
          return ret;
        },
      };
    });
  }

  function onFileDropEvent(acceptedFiles: File[], rejectedFiles: File[]) {
    onFileDropCommon((fileText) => calendarItemsCreator("vevent", fileText), acceptedFiles, rejectedFiles);
  }

  function onFileDropTask(acceptedFiles: File[], rejectedFiles: File[]) {
    onFileDropCommon((fileText) => calendarItemsCreator("vtodo", fileText), acceptedFiles, rejectedFiles);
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
  if (result !== undefined) {
    content = (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <CircleCheckIcon className="size-10 text-emerald-600" />
        <p>Imported {result.imported} items.</p>
        {result.skipped > 0 && (
          <p className="text-sm text-destructive">
            Skipped {result.skipped} {result.skipped === 1 ? "item" : "items"} that could not be imported.
          </p>
        )}
        {result.problems > 0 && (
          <p className="text-sm text-muted-foreground">See the errors list in the toolbar for details.</p>
        )}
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

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { ArchiveIcon, DownloadIcon, UploadIcon } from "lucide-react";
import { toast } from "sonner";

import * as Etebase from "etebase";

import { Button } from "@/components/ui/button";
import AppBarOverride from "../widgets/AppBarOverride";
import Container from "../widgets/Container";

import { useCredentials } from "../credentials";
import { useItems } from "../etebase-helpers";
import type { CachedCollection } from "../Pim/helpers";
import { exportCollection } from "../Pim/ImportExportMenu";
import { collectionFile, downloadBlob, type ZipEntry, zipFiles } from "../Pim/export";
import { CollectionGroups, collectionGroups } from "./CollectionList";
import ImportDialog from "./ImportDialog";

interface PropsType {
  collections: CachedCollection[];
}

function liveCount(items: Map<string, Etebase.Item> | undefined) {
  let count = 0;
  for (const item of items?.values() ?? []) {
    if (!item.isDeleted) {
      count++;
    }
  }
  return count;
}

export default function ImportExport(props: PropsType) {
  const etebase = useCredentials()!;
  const contacts = useItems(etebase, "etebase.vcard");
  const events = useItems(etebase, "etebase.vevent");
  const tasks = useItems(etebase, "etebase.vtodo");
  const [importInto, setImportInto] = React.useState<CachedCollection>();
  const [exportingAll, setExportingAll] = React.useState(false);

  const itemsByType: Record<string, Map<string, Map<string, Etebase.Item>> | undefined> = {
    "etebase.vcard": contacts,
    "etebase.vevent": events,
    "etebase.vtodo": tasks,
  };
  const loaded = !!contacts && !!events && !!tasks;
  const collections = props.collections.filter((col) => col.collectionType in itemsByType);

  function itemsOf(col: CachedCollection) {
    return itemsByType[col.collectionType]?.get(col.collection.uid);
  }

  async function exportAll() {
    setExportingAll(true);
    try {
      const entries: ZipEntry[] = [];
      let failed = 0;
      for (const col of collections) {
        const file = await collectionFile(col.collectionType, col.metadata.name ?? "", itemsOf(col)?.values());
        const folder = collectionGroups.find((group) => group.type === col.collectionType)!.title;
        entries.push({ folder, filename: file.filename, content: file.content });
        failed += file.failed;
      }
      const zip = zipFiles(entries);
      const date = new Date().toISOString().slice(0, 10);
      downloadBlob(new Blob([zip as BlobPart], { type: "application/zip" }), `EteSync export ${date}.zip`);
      if (failed > 0) {
        toast.warning(
          `${failed.toLocaleString()} ${failed === 1 ? "item" : "items"} couldn't be read and were skipped`
        );
      }
    } catch (e) {
      toast.error(`Could not export your data: ${e instanceof Error ? e.message : e}`);
    } finally {
      setExportingAll(false);
    }
  }

  return (
    <Container className="max-w-2xl">
      <AppBarOverride title="Import & Export" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Import vCard (.vcf) and iCalendar (.ics) files, or export your collections to use in other apps or keep as a
          backup.
        </p>
        <Button className="shrink-0" onClick={exportAll} disabled={!loaded || exportingAll || collections.length === 0}>
          <ArchiveIcon />
          {exportingAll ? "Exporting…" : "Export all"}
        </Button>
      </div>
      <CollectionGroups
        collections={collections}
        detail={(col) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {loaded ? liveCount(itemsOf(col)).toLocaleString() : ""}
          </span>
        )}
        actions={(col) => {
          const name = col.metadata.name;
          const readOnly = col.collection.accessLevel === Etebase.CollectionAccessLevel.ReadOnly;
          return (
            <>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Import into ${name}`}
                title={readOnly ? "Read-only" : `Import into ${name}`}
                disabled={readOnly}
                onClick={() => setImportInto(col)}
              >
                <UploadIcon />
                <span className="hidden sm:inline">Import</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Export ${name}`}
                title={`Export ${name}`}
                disabled={!loaded || liveCount(itemsOf(col)) === 0}
                onClick={() => exportCollection(col, itemsOf(col)?.values())}
              >
                <DownloadIcon />
                <span className="hidden sm:inline">Export</span>
              </Button>
            </>
          );
        }}
      />
      {importInto && <ImportDialog collection={importInto} open onClose={() => setImportInto(undefined)} />}
    </Container>
  );
}

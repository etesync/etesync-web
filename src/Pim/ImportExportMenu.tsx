// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { DownloadIcon, EllipsisVerticalIcon, UploadIcon } from "lucide-react";
import { toast } from "sonner";

import * as Etebase from "etebase";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import ImportDialog from "../Collections/ImportDialog";
import type { CachedCollection } from "./helpers";
import { downloadCollection, exportFormats } from "./export";

interface PropsType {
  collections: CachedCollection[];
  items: Map<string, Map<string, Etebase.Item>> | undefined;
  label: string;
  className?: string;
}

function plural(count: number, word: string) {
  return `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
}

export async function exportCollection(col: CachedCollection, items: Iterable<Etebase.Item> | undefined) {
  try {
    const { exported, failed } = await downloadCollection(col.collectionType, col.metadata.name ?? "", items);
    if (failed > 0) {
      toast.warning(
        `Exported ${plural(exported, "item")}; ${plural(failed, "item")} couldn't be read and were skipped`
      );
    }
  } catch (e) {
    toast.error(`Could not export ${col.metadata.name}: ${e instanceof Error ? e.message : e}`);
  }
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

export default function ImportExportMenu(props: PropsType) {
  const { collections, items } = props;
  const [importInto, setImportInto] = React.useState<CachedCollection>();
  const sorted = [...collections].sort((a, b) => (a.metadata.name ?? "").localeCompare(b.metadata.name ?? ""));
  const writable = sorted.filter((col) => col.collection.accessLevel !== Etebase.CollectionAccessLevel.ReadOnly);
  const formatName = exportFormats[collections[0]?.collectionType]?.formatName ?? "file";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className={props.className} aria-label={props.label} title={props.label}>
            <EllipsisVerticalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuLabel>Export as {formatName}</DropdownMenuLabel>
          {sorted.map((col) => {
            const colItems = items?.get(col.collection.uid);
            const count = liveCount(colItems);
            return (
              <DropdownMenuItem
                key={col.collection.uid}
                disabled={count === 0}
                onSelect={() => exportCollection(col, colItems?.values())}
              >
                <DownloadIcon />
                <span className="flex-1 truncate">Export {col.metadata.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
              </DropdownMenuItem>
            );
          })}
          {writable.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Import from {formatName}</DropdownMenuLabel>
              {writable.map((col) => (
                <DropdownMenuItem key={col.collection.uid} onSelect={() => setImportInto(col)}>
                  <UploadIcon />
                  <span className="flex-1 truncate">Import into {col.metadata.name}</span>
                </DropdownMenuItem>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {importInto && <ImportDialog collection={importInto} open onClose={() => setImportInto(undefined)} />}
    </>
  );
}

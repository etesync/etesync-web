// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import * as Etebase from "etebase";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { useCredentials } from "../credentials";
import LoadingIndicator from "../widgets/LoadingIndicator";
import GenericChangeHistory from "../components/GenericChangeHistory";
import { useItems } from "../etebase-helpers";
import type { CachedCollection } from "./helpers";
import PageNotFound from "../PageNotFound";

export interface CachedItem {
  item: Etebase.Item;
  metadata: Etebase.ItemMetadata;
  content: string;
}

async function loadRevisions(etebase: Etebase.Account, col: Etebase.Collection, item: Etebase.Item) {
  const ret: CachedItem[] = [];
  const colMgr = etebase.getCollectionManager();
  const itemManager = colMgr.getItemManager(col);

  let iterator: string | null = null;
  let done = false;
  while (!done) {
    const revisions = await itemManager.itemRevisions(item, { iterator, limit: 30 });
    iterator = revisions.iterator as string;
    done = revisions.done;

    for (const item of revisions.data) {
      ret.push({
        item,
        metadata: item.getMeta(),
        content: await item.getContent(Etebase.OutputFormat.String),
      });
    }
  }

  return ret;
}

interface PropsType {
  collection: CachedCollection;
  itemUid: string;
}

export default function ItemChangeHistory(props: PropsType) {
  const [entries, setEntries] = React.useState<CachedItem[]>();
  const [dialog, setDialog] = React.useState<CachedItem>();
  const etebase = useCredentials()!;
  const { collection, collectionType } = props.collection;
  const items = useItems(etebase, collectionType);

  const item = items?.get(collection.uid)?.get(props.itemUid);

  React.useEffect(() => {
    if (item) {
      loadRevisions(etebase, collection, item).then((entries) => setEntries(entries));
    }
  }, [etebase, collection, item]);

  if (!item) {
    return <PageNotFound />;
  }

  if (!entries) {
    return <LoadingIndicator className="mx-auto" />;
  }

  return (
    <>
      <Dialog open={dialog !== undefined} onOpenChange={(open) => !open && setDialog(undefined)}>
        <DialogContent showCloseButton={false} aria-describedby={undefined} className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Raw Content</DialogTitle>
          </DialogHeader>
          <div className="grid min-w-0 gap-3 text-sm">
            <div className="grid gap-1">
              <span className="font-medium">Revision UID</span>
              <code className="rounded bg-muted px-2 py-1 font-mono text-xs break-all">{dialog?.item.etag}</code>
            </div>
            <div className="grid min-w-0 gap-1">
              <span className="font-medium">Content</span>
              <pre className="max-h-[50dvh] overflow-auto rounded bg-muted p-3 font-mono text-xs">
                {dialog?.content}
              </pre>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(undefined)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <GenericChangeHistory items={entries} onItemClick={setDialog} />
    </>
  );
}

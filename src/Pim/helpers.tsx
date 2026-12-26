// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import memoize from "memoizee";

import { startActivity } from "../activity";

import * as Etebase from "etebase";

import type { PimType } from "../pim-types";
import { getCollectionManager } from "../etebase-helpers";
import { asyncDispatch, store } from "../store";
import { itemBatch, appendError } from "../store/actions";

export const defaultColor = "#8BC34A";

export interface CachedCollection {
  collection: Etebase.Collection;
  metadata: Etebase.ItemMetadata;
  collectionType: string;
}

export function getRawItemNavigationUid(collectionUid: string, itemUid: string) {
  // Both collectionUid and itemUid are url safe
  return `${collectionUid}|${itemUid}`;
}

export function getItemNavigationUid(item: PimType) {
  return getRawItemNavigationUid(item.collectionUid!, item.itemUid!);
}

export function getDecryptCollectionsFunction(_colType?: string) {
  return memoize(
    async (collections: Etebase.Collection[]) => {
      const entries: CachedCollection[] = [];
      if (collections) {
        for (const collection of collections) {
          try {
            entries.push({
              collection,
              metadata: collection.getMeta(),
              collectionType: collection.getCollectionType(),
            });
          } catch (e) {
            store.dispatch(appendError(e));
          }
        }
      }

      return entries;
    },
    { max: 1 }
  );
}

const itemTypeNames: Record<string, [string, string]> = {
  "etebase.vcard": ["contacts", "Contact"],
  "etebase.vevent": ["events", "Event"],
  "etebase.vtodo": ["tasks", "Task"],
};

const reportedItemErrors = new Set<string>();

function reportItemError(item: Etebase.Item, message: string) {
  const key = `${item.etag}|${message}`;
  if (reportedItemErrors.has(key)) {
    return;
  }
  reportedItemErrors.add(key);
  store.dispatch(appendError(new Error(message)));
}

function describeItem(item: Etebase.Item, parsed?: PimType) {
  let name: string | undefined;
  if (parsed) {
    name = (parsed as { summary?: string }).summary || parsed.uid;
  }
  if (!name) {
    try {
      name = item.getMeta().name;
    } catch {
      name = undefined;
    }
  }
  return `"${name || item.uid}"`;
}

export function getDecryptItemsFunction<T extends PimType>(colType: string, parseFunc: (str: string) => T) {
  const [typeName, itemLabel] = itemTypeNames[colType] ?? ["items", "Item"];
  return memoize(
    async (items: Map<string, Map<string, Etebase.Item>>) => {
      const entries: Map<string, Map<string, T>> = new Map();
      if (!items) {
        return entries;
      }

      let total = 0;
      for (const col of items.values()) {
        total += col.size;
      }
      const activity = startActivity(`Decrypting ${typeName}`);
      let done = 0;
      try {
        for (const [colUid, col] of items.entries()) {
          const cur = new Map();
          entries.set(colUid, cur);
          for (const item of col.values()) {
            if (++done % 25 === 0) {
              activity.update(`Decrypting ${typeName} ${done.toLocaleString()}/${total.toLocaleString()}`);
              // Yield so the UI stays responsive and the progress can render.
              await new Promise((resolve) => setTimeout(resolve, 0));
            }
            if (item.isDeleted) {
              continue;
            }
            try {
              const parsed = parseFunc(await item.getContent(Etebase.OutputFormat.String));
              parsed.collectionUid = colUid;
              parsed.itemUid = item.uid;
              cur.set(item.uid, parsed);
              if (parsed.parseErrors?.length) {
                reportItemError(item, `${itemLabel} ${describeItem(item, parsed)}: ${parsed.parseErrors.join("; ")}`);
              }
            } catch (e) {
              reportItemError(
                item,
                `${itemLabel} ${describeItem(item)} could not be loaded: ${e instanceof Error ? e.message : e}`
              );
            }
          }
        }
      } finally {
        activity.done();
      }

      return entries;
    },
    { max: 1 }
  );
}

export async function itemSave(
  etebase: Etebase.Account,
  collection: Etebase.Collection,
  items: Map<string, Map<string, Etebase.Item>>,
  item: PimType,
  collectionUid: string,
  originalItem?: PimType
): Promise<void> {
  const itemUid = originalItem?.itemUid;
  const colMgr = getCollectionManager(etebase);
  const itemMgr = colMgr.getItemManager(collection);

  const mtime = Date.now();
  const content = item.toIcal();

  let eteItem;
  if (itemUid) {
    // Existing item
    eteItem = items!.get(collectionUid)?.get(itemUid)!;
    await eteItem.setContent(content);
    const meta = eteItem.getMeta();
    meta.mtime = mtime;
    eteItem.setMeta(meta);
  } else {
    // New
    const meta: Etebase.ItemMetadata = {
      mtime,
      name: item.uid,
    };
    eteItem = await itemMgr.create(meta, content);
  }

  await asyncDispatch(itemBatch(collection, itemMgr, [eteItem]));
}

export async function itemDelete(
  etebase: Etebase.Account,
  collection: Etebase.Collection,
  items: Map<string, Map<string, Etebase.Item>>,
  item: PimType,
  collectionUid: string
) {
  const itemUid = item.itemUid!;
  const colMgr = getCollectionManager(etebase);
  const itemMgr = colMgr.getItemManager(collection);

  const eteItem = items!.get(collectionUid)?.get(itemUid)!;
  const mtime = Date.now();
  const meta = eteItem.getMeta();
  meta.mtime = mtime;
  eteItem.setMeta(meta);
  eteItem.delete(true);

  await asyncDispatch(itemBatch(collection, itemMgr, [eteItem]));
}

interface PimFabPropsType {
  onClick: () => void;
  label?: string;
}

export function PimFab(props: PimFabPropsType) {
  return (
    <Button
      size="icon-lg"
      aria-label={props.label ?? "Add"}
      title={props.label ?? "Add"}
      className="fixed right-5 bottom-5 z-40 size-14 rounded-full shadow-lg [&_svg:not([class*='size-'])]:size-6"
      onClick={props.onClick}
    >
      <PlusIcon />
    </Button>
  );
}

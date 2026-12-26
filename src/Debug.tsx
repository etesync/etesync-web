// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import * as Etebase from "etebase";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import AppBarOverride from "./widgets/AppBarOverride";
import Container from "./widgets/Container";
import { useSelector } from "react-redux";
import type { StoreState } from "./store";
import { useCredentials } from "./credentials";
import { getCollectionManager } from "./etebase-helpers";

export default function Debug() {
  const etebase = useCredentials()!;
  const [stateCollectionUid, setCollectionUid] = React.useState("");
  const [itemsUids, setEntriesUids] = React.useState("");
  const [result, setResult] = React.useState("");
  const cacheCollections = useSelector((state: StoreState) => state.cache.collections);
  const cacheItems = useSelector((state: StoreState) => state.cache.items);

  function handleInputChange(func: (value: string) => void) {
    return (event: React.ChangeEvent<any>) => {
      func(event.target.value);
    };
  }

  return (
    <Container className="max-w-3xl">
      <AppBarOverride title="Debug" />
      <div className="grid gap-2">
        <Label htmlFor="debug-collection-uid">Collection UID</Label>
        <Input
          id="debug-collection-uid"
          className="font-mono"
          value={stateCollectionUid}
          onChange={handleInputChange(setCollectionUid)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="debug-item-uids">Item UIDs</Label>
        <Textarea
          id="debug-item-uids"
          className="font-mono"
          value={itemsUids}
          onChange={handleInputChange(setEntriesUids)}
        />
        <p className="text-sm text-muted-foreground">One UID per line, or "all" for every item.</p>
      </div>
      <Button
        className="w-fit"
        onClick={async () => {
          const colUid = stateCollectionUid.trim();
          const cachedCollection = cacheCollections.get(colUid);
          const colItems = cacheItems.get(colUid);
          if (!colItems || !cachedCollection) {
            setResult("Error: collection uid not found.");
            return;
          }

          const colMgr = getCollectionManager(etebase);
          const col = colMgr.cacheLoad(cachedCollection);
          const itemMgr = colMgr.getItemManager(col);

          const wantedEntries: Record<string, boolean> = {};
          const wantAll = itemsUids.trim() === "all";
          itemsUids.split("\n").forEach((ent) => (wantedEntries[ent.trim()] = true));

          const retEntries = [];
          console.log(wantAll, colItems.size);
          for (const cached of colItems.values()) {
            const item = itemMgr.cacheLoad(cached);
            const meta = item.getMeta();
            const content = await item.getContent(Etebase.OutputFormat.String);
            if (wantAll || wantedEntries[item.uid]) {
              retEntries.push(`${JSON.stringify(meta)}\n${content}`);
            }
          }

          setResult(retEntries.join("\n\n"));
        }}
      >
        Decrypt
      </Button>
      <div className="grid gap-2">
        <h2 className="text-sm font-medium">Result</h2>
        <pre className="max-h-[60dvh] min-h-24 overflow-auto rounded-lg border bg-muted p-3 font-mono text-xs">
          {result}
        </pre>
      </div>
    </Container>
  );
}

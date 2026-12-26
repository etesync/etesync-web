// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import AppBarOverride from "../widgets/AppBarOverride";
import Container from "../widgets/Container";

import type { CachedCollection } from "../Pim/helpers";
import { CollectionGroups } from "./CollectionList";
import ImportDialog from "./ImportDialog";

interface PropsType {
  collections: CachedCollection[];
}

export default function CollectionImport(props: PropsType) {
  const [selectedCollection, setSelectedCollection] = React.useState<CachedCollection>();

  return (
    <Container className="max-w-2xl">
      <AppBarOverride title="Import" />
      <p className="text-sm text-muted-foreground">Choose the collection to import entries into.</p>
      <CollectionGroups collections={props.collections} onClick={setSelectedCollection} />
      {selectedCollection && (
        <ImportDialog collection={selectedCollection} open onClose={() => setSelectedCollection(undefined)} />
      )}
    </Container>
  );
}

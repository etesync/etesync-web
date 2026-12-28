// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { FileInputIcon, FileOutputIcon, PencilIcon, UsersIcon } from "lucide-react";

import * as Etebase from "etebase";

import { Badge } from "@/components/ui/badge";
import AppBarOverride from "../widgets/AppBarOverride";
import Container from "../widgets/Container";
import ColorBox from "../widgets/ColorBox";

import CollectionChangeEntries from "./CollectionChangeEntries";
import ImportDialog from "./ImportDialog";
import AppBarLink, { AppBarButton } from "./AppBarLink";
import { collectionSupportsColor, collectionTypeNames } from "./CollectionList";

import { routeResolver } from "../App";

import { type CachedCollection, defaultColor } from "../Pim/helpers";
import { exportCollection } from "../Pim/ImportExportMenu";
import { useCredentials } from "../credentials";
import { useItems } from "../etebase-helpers";

const accessLevelNames: Record<number, string> = {
  [Etebase.CollectionAccessLevel.Admin]: "Admin",
  [Etebase.CollectionAccessLevel.ReadWrite]: "Read-write",
  [Etebase.CollectionAccessLevel.ReadOnly]: "Read only",
};

interface PropsType {
  collection: CachedCollection;
}

export default function Collection(props: PropsType) {
  const [importDialogOpen, setImportDialogOpen] = React.useState(false);
  const { collection, metadata, collectionType } = props.collection;
  const isAdmin = collection.accessLevel === Etebase.CollectionAccessLevel.Admin;
  const isReadOnly = collection.accessLevel === Etebase.CollectionAccessLevel.ReadOnly;
  const etebase = useCredentials()!;
  const items = useItems(etebase, collectionType);

  return (
    <>
      <AppBarOverride title={metadata.name!}>
        {isAdmin && (
          <>
            <AppBarLink to={routeResolver.getRoute("collections._id.edit", { colUid: collection.uid })} label="Edit">
              <PencilIcon />
            </AppBarLink>
            <AppBarLink
              to={routeResolver.getRoute("collections._id.members", { colUid: collection.uid })}
              label="Members"
            >
              <UsersIcon />
            </AppBarLink>
          </>
        )}
        {!isReadOnly && (
          <AppBarButton label="Import" onClick={() => setImportDialogOpen(true)}>
            <FileInputIcon />
          </AppBarButton>
        )}
        <AppBarButton
          label="Export"
          disabled={!items}
          onClick={() => exportCollection(props.collection, items?.get(collection.uid)?.values())}
        >
          <FileOutputIcon />
        </AppBarButton>
      </AppBarOverride>
      <Container>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {collectionSupportsColor(collectionType) && <ColorBox size={12} color={metadata.color || defaultColor} />}
            <span>{collectionTypeNames[collectionType] ?? collectionType}</span>
            <Badge variant="secondary">{accessLevelNames[collection.accessLevel]}</Badge>
          </div>
          {metadata.description && <p className="text-sm">{metadata.description}</p>}
        </div>
        <h2 className="text-base font-semibold">Change history</h2>
        <CollectionChangeEntries collection={props.collection} />
      </Container>

      {importDialogOpen && (
        <ImportDialog collection={props.collection} open onClose={() => setImportDialogOpen(false)} />
      )}
    </>
  );
}

// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { Switch, Route, useHistory, useLocation } from "react-router";

import * as Etebase from "etebase";

import { HistoryIcon, ListPlusIcon, PencilIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import { TaskType, type PimType } from "../pim-types";
import { useCredentials } from "../credentials";
import { useItems, useCollections } from "../etebase-helpers";
import { routeResolver } from "../App";
import TaskList from "./TaskList";
import Task from "./Task";
import LoadingIndicator from "../widgets/LoadingIndicator";
import TaskEdit from "./TaskEdit";
import PageNotFound, { PageNotFoundRoute } from "../PageNotFound";
import { childrenOf } from "./hierarchy";

import {
  type CachedCollection,
  getItemNavigationUid,
  getDecryptCollectionsFunction,
  getDecryptItemsFunction,
  PimFab,
  itemSave,
  itemDelete,
} from "../Pim/helpers";
import ItemChangeHistory from "../Pim/ItemChangeHistory";

const colType = "etebase.vtodo";

const decryptCollections = getDecryptCollectionsFunction(colType);
const decryptItems = getDecryptItemsFunction(colType, TaskType.parse);

export default function TasksMain() {
  const [entries, setEntries] = React.useState<Map<string, Map<string, TaskType>>>();
  const [cachedCollections, setCachedCollections] = React.useState<CachedCollection[]>();
  const history = useHistory();
  const location = useLocation();
  const etebase = useCredentials()!;
  const collections = useCollections(etebase, colType);
  const items = useItems(etebase, colType);

  React.useEffect(() => {
    if (!collections || !items) {
      return;
    }
    (async () => {
      const colEntries = await decryptCollections(collections);
      const entries = await decryptItems(items);

      setCachedCollections(colEntries);
      setEntries(entries);
    })();
  }, [items, collections]);

  if (!entries || !cachedCollections) {
    return <LoadingIndicator />;
  }

  async function onItemSave(item: PimType, collectionUid: string, originalItem?: PimType): Promise<void> {
    const collection = collections!.find((x) => x.uid === collectionUid)!;
    await itemSave(etebase, collection, items!, item, collectionUid, originalItem);
  }

  async function onItemDelete(item: PimType, collectionUid: string) {
    const collection = collections!.find((x) => x.uid === collectionUid)!;
    await itemDelete(etebase, collection, items!, item, collectionUid);

    history.push(routeResolver.getRoute("pim.tasks"));
  }

  function getEntry(navigationUid: string) {
    const [colUid, itemUid] = navigationUid.split("|");
    return entries!.get(colUid)?.get(itemUid);
  }

  function showItem(item: TaskType) {
    history.push(routeResolver.getRoute("pim.tasks._id", { itemUid: getItemNavigationUid(item) }));
  }

  function addSubtask(parent: TaskType) {
    const search = new URLSearchParams({ parent: getItemNavigationUid(parent) });
    history.push(`${routeResolver.getRoute("pim.tasks.new")}?${search}`);
  }

  function onCancel() {
    history.goBack();
  }

  const flatEntries: TaskType[] = [];
  for (const col of entries.values()) {
    for (const item of col.values()) {
      flatEntries.push(item);
    }
  }

  return (
    <Switch>
      <Route path={routeResolver.getRoute("pim.tasks")} exact>
        <TaskList
          entries={flatEntries}
          collections={cachedCollections}
          onItemClick={showItem}
          onAddSubtask={addSubtask}
          onItemSave={onItemSave}
        />
        <PimFab label="New task" onClick={() => history.push(routeResolver.getRoute("pim.tasks.new"))} />
      </Route>
      <Route
        path={routeResolver.getRoute("pim.tasks.new")}
        exact
        render={() => {
          const parentNavigationUid = new URLSearchParams(location.search).get("parent");
          const parent = parentNavigationUid ? getEntry(parentNavigationUid) : undefined;
          return (
            <TaskEdit
              key={parent?.uid}
              initialCollection={parent?.collectionUid}
              initialParent={parent?.uid}
              tasks={flatEntries}
              collections={cachedCollections}
              onSave={onItemSave}
              onDelete={onItemDelete}
              onCancel={onCancel}
              history={history}
            />
          );
        }}
      />
      <Route
        path={routeResolver.getRoute("pim.tasks._id.log")}
        render={({ match }) => {
          // We have this path outside because we don't want the item existing check
          const [colUid, itemUid] = match.params.itemUid!.split("|");
          const cachedCollection = cachedCollections!.find((x) => x.collection.uid === colUid)!;
          if (!cachedCollection) {
            return <PageNotFound />;
          }

          return <ItemChangeHistory collection={cachedCollection} itemUid={itemUid} />;
        }}
      />
      <Route
        path={routeResolver.getRoute("pim.tasks._id")}
        render={({ match }) => {
          const [colUid, itemUid] = match.params.itemUid!.split("|");
          const item = entries.get(colUid)?.get(itemUid);
          if (!item) {
            return <PageNotFound />;
          }

          const collection = collections!.find((x) => x.uid === colUid)!;
          const readOnly = collection.accessLevel === Etebase.CollectionAccessLevel.ReadOnly;
          const collectionTasks = Array.from(entries.get(colUid)!.values());
          const parent = item.relatedTo ? collectionTasks.find((x) => x.uid === item.relatedTo) : undefined;

          return (
            <Switch>
              <Route path={routeResolver.getRoute("pim.tasks._id.edit")} exact>
                <TaskEdit
                  key={itemUid}
                  initialCollection={item.collectionUid}
                  item={item}
                  tasks={flatEntries}
                  collections={cachedCollections}
                  onSave={onItemSave}
                  onDelete={onItemDelete}
                  onCancel={onCancel}
                  history={history}
                />
              </Route>
              <Route path={routeResolver.getRoute("pim.tasks._id")} exact>
                <div className="mb-4 flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      history.push(routeResolver.getRoute("pim.tasks._id.log", { itemUid: getItemNavigationUid(item) }))
                    }
                  >
                    <HistoryIcon />
                    Change History
                  </Button>

                  <Button variant="outline" disabled={readOnly} onClick={() => addSubtask(item)}>
                    <ListPlusIcon />
                    Add subtask
                  </Button>

                  <Button
                    disabled={readOnly}
                    onClick={() =>
                      history.push(
                        routeResolver.getRoute("pim.tasks._id.edit", { itemUid: getItemNavigationUid(item) })
                      )
                    }
                  >
                    <PencilIcon />
                    Edit
                  </Button>
                </div>
                <Task
                  item={item}
                  parent={parent}
                  subtasks={childrenOf(collectionTasks, item.uid)}
                  onTaskClick={showItem}
                />
              </Route>
              <PageNotFoundRoute />
            </Switch>
          );
        }}
      />
      <PageNotFoundRoute />
    </Switch>
  );
}

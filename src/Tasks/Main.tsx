// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { Switch, Route, useHistory, useLocation } from "react-router";

import * as Etebase from "etebase";

import { HistoryIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import { TaskType, type PimType } from "../pim-types";
import { useCredentials } from "../credentials";
import { useItems, useCollections, getCollectionManager } from "../etebase-helpers";
import { asyncDispatch } from "../store";
import { itemBatch } from "../store/actions";
import { routeResolver } from "../App";
import TaskList from "./TaskList";
import Task from "./Task";
import LoadingIndicator from "../widgets/LoadingIndicator";
import Container from "../widgets/Container";
import TaskEdit from "./TaskEdit";
import PageNotFound, { PageNotFoundRoute } from "../PageNotFound";
import { childrenOf } from "./hierarchy";

import {
  type CachedCollection,
  defaultColor,
  getItemNavigationUid,
  getDecryptCollectionsFunction,
  getDecryptItemsFunction,
  PimFab,
  itemSave,
  itemDelete,
} from "../Pim/helpers";
import ItemChangeHistory from "../Pim/ItemChangeHistory";
import ImportExportMenu from "../Pim/ImportExportMenu";

const colType = "etebase.vtodo";

const decryptCollections = getDecryptCollectionsFunction(colType);
const decryptItems = getDecryptItemsFunction(colType, TaskType.parse);

interface PanelProps {
  title: React.ReactNode;
  color?: string;
  onClose: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

function TaskPanel(props: PanelProps) {
  return (
    <section
      aria-label="Task details"
      className="flex w-full min-w-0 flex-col bg-card text-card-foreground md:w-[24rem] md:shrink-0 md:overflow-y-auto md:border-l lg:w-[28rem]"
    >
      <div className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-card/95 px-2 pl-4 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        {props.color && (
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: props.color }} aria-hidden />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">{props.title}</span>
        {props.actions}
        <Button variant="ghost" size="icon-sm" aria-label="Close" title="Close" onClick={props.onClose}>
          <XIcon />
        </Button>
      </div>
      <div className="flex-1">{props.children}</div>
    </section>
  );
}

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
    return <LoadingIndicator className="mx-auto mt-10" />;
  }

  const listRoute = routeResolver.getRoute("pim.tasks");

  async function onItemSave(item: PimType, collectionUid: string, originalItem?: PimType): Promise<void> {
    const collection = collections!.find((x) => x.uid === collectionUid)!;
    await itemSave(etebase, collection, items!, item, collectionUid, originalItem);
  }

  async function onItemDelete(item: PimType, collectionUid: string) {
    const collection = collections!.find((x) => x.uid === collectionUid)!;
    await itemDelete(etebase, collection, items!, item, collectionUid);

    history.push(listRoute);
  }

  async function onItemsDelete(tasks: TaskType[]) {
    const byCollection = new Map<string, TaskType[]>();
    for (const task of tasks) {
      byCollection.set(task.collectionUid!, [...(byCollection.get(task.collectionUid!) ?? []), task]);
    }
    const colMgr = getCollectionManager(etebase);
    for (const [colUid, colTasks] of byCollection) {
      const collection = collections!.find((x) => x.uid === colUid)!;
      const itemMgr = colMgr.getItemManager(collection);
      const mtime = Date.now();
      const eteItems = colTasks.map((task) => {
        const eteItem = items!.get(colUid)!.get(task.itemUid!)!;
        const meta = eteItem.getMeta();
        meta.mtime = mtime;
        eteItem.setMeta(meta);
        eteItem.delete(true);
        return eteItem;
      });
      await asyncDispatch(itemBatch(collection, itemMgr, eteItems));
    }

    const open = location.pathname.split("/")[3];
    if (open && tasks.some((x) => getItemNavigationUid(x) === decodeURIComponent(open))) {
      history.push(listRoute);
    }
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

  function closePanel() {
    history.push(listRoute);
  }

  function isReadOnly(colUid: string) {
    return collections!.find((x) => x.uid === colUid)?.accessLevel === Etebase.CollectionAccessLevel.ReadOnly;
  }

  function collectionMeta(colUid: string) {
    return cachedCollections!.find((x) => x.collection.uid === colUid)?.metadata;
  }

  const flatEntries: TaskType[] = [];
  for (const col of entries.values()) {
    for (const item of col.values()) {
      flatEntries.push(item);
    }
  }

  function renderNewPanel() {
    const parentNavigationUid = new URLSearchParams(location.search).get("parent");
    const parent = parentNavigationUid ? getEntry(parentNavigationUid) : undefined;
    const close = () => (parent ? showItem(parent) : closePanel());
    return (
      <TaskPanel title={parent ? `New subtask of ${parent.title || "Untitled task"}` : "New task"} onClose={close}>
        <TaskEdit
          key={parent?.uid ?? "new"}
          initialCollection={parent?.collectionUid}
          initialParent={parent?.uid}
          tasks={flatEntries}
          collections={cachedCollections!}
          onSave={onItemSave}
          onDelete={onItemDelete}
          onClose={close}
          autoFocus
        />
      </TaskPanel>
    );
  }

  function renderItemPanel(navigationUid: string, edit: boolean) {
    const [colUid, itemUid] = navigationUid.split("|");
    const item = entries!.get(colUid)?.get(itemUid);
    if (!item) {
      return (
        <TaskPanel title="Task" onClose={closePanel}>
          <PageNotFound />
        </TaskPanel>
      );
    }

    const meta = collectionMeta(colUid);
    const readOnly = isReadOnly(colUid);
    const collectionTasks = Array.from(entries!.get(colUid)!.values());
    const parent = item.relatedTo ? collectionTasks.find((x) => x.uid === item.relatedTo) : undefined;

    return (
      <TaskPanel
        title={meta?.name}
        color={meta?.color || defaultColor}
        onClose={closePanel}
        actions={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Change History"
            title="Change History"
            onClick={() => history.push(routeResolver.getRoute("pim.tasks._id.log", { itemUid: navigationUid }))}
          >
            <HistoryIcon />
          </Button>
        }
      >
        {readOnly ? (
          <div className="p-4">
            <Task item={item} parent={parent} subtasks={childrenOf(collectionTasks, item.uid)} onTaskClick={showItem} />
          </div>
        ) : (
          <TaskEdit
            key={itemUid}
            initialCollection={item.collectionUid}
            item={item}
            tasks={flatEntries}
            collections={cachedCollections!}
            onSave={onItemSave}
            onDelete={onItemDelete}
            onClose={closePanel}
            onOpenTask={showItem}
            onAddSubtask={addSubtask}
            autoFocus={edit}
          />
        )}
      </TaskPanel>
    );
  }

  return (
    <Switch>
      <Route
        path={routeResolver.getRoute("pim.tasks._id.log")}
        render={({ match }) => {
          // We have this path outside because we don't want the item existing check
          const [colUid, itemUid] = match.params.itemUid!.split("|");
          const cachedCollection = cachedCollections!.find((x) => x.collection.uid === colUid)!;
          return (
            <div className="min-w-0 flex-1 md:overflow-y-auto">
              <Container>
                {cachedCollection ? (
                  <ItemChangeHistory collection={cachedCollection} itemUid={itemUid} />
                ) : (
                  <PageNotFound />
                )}
              </Container>
            </div>
          );
        }}
      />
      <Route
        path={[
          routeResolver.getRoute("pim.tasks.new"),
          routeResolver.getRoute("pim.tasks._id.edit"),
          routeResolver.getRoute("pim.tasks._id"),
          listRoute,
        ]}
        exact
        render={({ match }) => {
          let panel: React.ReactNode = null;
          let selected: string | undefined;
          if (match.path === routeResolver.getRoute("pim.tasks.new")) {
            panel = renderNewPanel();
          } else if (match.path !== listRoute) {
            const itemUid = (match.params as { itemUid: string }).itemUid;
            selected = itemUid;
            panel = renderItemPanel(itemUid, match.path === routeResolver.getRoute("pim.tasks._id.edit"));
          }

          return (
            <div className="flex min-w-0 flex-1">
              <TaskList
                entries={flatEntries}
                collections={cachedCollections}
                selected={selected}
                panelOpen={!!panel}
                onItemClick={showItem}
                onAddSubtask={addSubtask}
                onItemSave={onItemSave}
                onNewTask={() => history.push(routeResolver.getRoute("pim.tasks.new"))}
                onDeleteTasks={onItemsDelete}
                menu={<ImportExportMenu collections={cachedCollections} items={items} label="Import or export lists" />}
              />
              {panel}
              {!panel && (
                <div className="md:hidden">
                  <PimFab label="New task" onClick={() => history.push(routeResolver.getRoute("pim.tasks.new"))} />
                </div>
              )}
            </div>
          );
        }}
      />
      <PageNotFoundRoute />
    </Switch>
  );
}

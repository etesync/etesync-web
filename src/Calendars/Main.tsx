// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { Switch, Route, useHistory } from "react-router";

import * as Etebase from "etebase";

import { useSelector } from "react-redux";
import type { View } from "react-big-calendar";
import { CopyIcon, HistoryIcon, PanelLeftIcon, PencilIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

import { EventType, type PimType } from "../pim-types";
import { useCredentials } from "../credentials";
import { useItems, useCollections } from "../etebase-helpers";
import { routeResolver } from "../App";
import Calendar, { ToolbarStartContext } from "./Calendar";
import CalendarSidebar from "./Sidebar";
import Event from "./Event";
import LoadingIndicator from "../widgets/LoadingIndicator";
import EventEdit from "./EventEdit";
import PageNotFound, { PageNotFoundRoute } from "../PageNotFound";

import {
  type CachedCollection,
  getItemNavigationUid,
  getDecryptCollectionsFunction,
  getDecryptItemsFunction,
  PimFab,
  itemDelete,
  itemSave,
  defaultColor,
} from "../Pim/helpers";
import ItemChangeHistory from "../Pim/ItemChangeHistory";
import { type StoreState, useAppDispatch } from "../store";
import { setSettings } from "../store/actions";

const colType = "etebase.vevent";

const decryptCollections = getDecryptCollectionsFunction(colType);
const decryptItems = getDecryptItemsFunction(colType, EventType.parse);

// Kept outside of the component so the calendar stays on the same date when coming back from another page.
let lastDate: Date | undefined;
const emptyHidden: string[] = [];

export default function CalendarsMain() {
  const [entries, setEntries] = React.useState<Map<string, Map<string, EventType>>>();
  const [cachedCollections, setCachedCollections] = React.useState<CachedCollection[]>();
  const history = useHistory();
  const etebase = useCredentials()!;
  const collections = useCollections(etebase, colType);
  const items = useItems(etebase, colType);
  const dispatch = useAppDispatch();
  const view = (useSelector((state: StoreState) => state.settings.calendarView) as View | undefined) ?? "month";
  const hidden = useSelector((state: StoreState) => state.settings.calendarHidden) ?? emptyHidden;
  const [date, setDateState] = React.useState(() => lastDate ?? new Date());
  const [sidebarOpen, setSidebarOpen] = React.useState(false);

  function setDate(newDate: Date) {
    lastDate = newDate;
    setDateState(newDate);
  }

  React.useEffect(() => {
    if (!collections || !items) {
      return;
    }
    (async () => {
      const colEntries = await decryptCollections(collections);

      const entries = await decryptItems(items);

      for (const collection of colEntries) {
        const items = entries.get(collection.collection.uid)!;
        for (const item of items.values()) {
          item.collectionColor = collection.metadata.color || defaultColor;
        }
      }

      setCachedCollections(colEntries);
      setEntries(entries);
    })();
  }, [items, collections]);

  const flatEntries = React.useMemo(() => {
    const ret: EventType[] = [];
    for (const [colUid, col] of entries?.entries() ?? []) {
      if (hidden.includes(colUid)) {
        continue;
      }
      for (const item of col.values()) {
        ret.push(item);
      }
    }
    return ret;
  }, [entries, hidden]);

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

    history.push(routeResolver.getRoute("pim.events"));
  }

  function onCancel() {
    history.goBack();
  }

  function toggleCollection(uid: string, visible: boolean) {
    const newHidden = hidden.filter((x) => x !== uid);
    if (!visible) {
      newHidden.push(uid);
    }
    dispatch(setSettings({ calendarHidden: newHidden }));
  }

  const sidebarProps = {
    date,
    view,
    collections: cachedCollections,
    hidden,
    onToggleCollection: toggleCollection,
  };

  return (
    <Switch>
      <Route path={routeResolver.getRoute("pim.events")} exact>
        <div className="flex gap-6">
          <CalendarSidebar {...sidebarProps} onDateChange={setDate} className="hidden w-60 shrink-0 lg:flex" />
          <ToolbarStartContext.Provider
            value={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Show calendars"
                title="Show calendars"
                onClick={() => setSidebarOpen(true)}
              >
                <PanelLeftIcon />
              </Button>
            }
          >
            <Calendar
              entries={flatEntries}
              date={date}
              view={view}
              onNavigate={setDate}
              onView={(newView) => dispatch(setSettings({ calendarView: newView }))}
              onItemClick={(item: EventType) =>
                history.push(routeResolver.getRoute("pim.events._id", { itemUid: getItemNavigationUid(item) }))
              }
              onSlotClick={(start?: Date, end?: Date) =>
                history.push(routeResolver.getRoute("pim.events.new"), { start, end })
              }
            />
          </ToolbarStartContext.Provider>
        </div>
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent side="left" className="w-80 overflow-y-auto" aria-describedby={undefined}>
            <SheetHeader className="pb-0">
              <SheetTitle>Calendars</SheetTitle>
            </SheetHeader>
            <CalendarSidebar
              {...sidebarProps}
              onDateChange={(newDate) => {
                setDate(newDate);
                setSidebarOpen(false);
              }}
              className="px-4 pb-4"
            />
          </SheetContent>
        </Sheet>
        <PimFab onClick={() => history.push(routeResolver.getRoute("pim.events.new"))} />
      </Route>
      <Route path={routeResolver.getRoute("pim.events.new")} exact>
        <EventEdit
          collections={cachedCollections}
          onSave={onItemSave}
          onDelete={onItemDelete}
          onCancel={onCancel}
          history={history}
        />
      </Route>
      <Route
        path={routeResolver.getRoute("pim.events._id.log")}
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
        path={routeResolver.getRoute("pim.events._id")}
        render={({ match }) => {
          const [colUid, itemUid] = match.params.itemUid!.split("|");
          const item = entries.get(colUid)?.get(itemUid);
          if (!item) {
            return <PageNotFound />;
          }

          const collection = collections!.find((x) => x.uid === colUid)!;
          const readOnly = collection.accessLevel === Etebase.CollectionAccessLevel.ReadOnly;

          return (
            <Switch>
              <Route path={routeResolver.getRoute("pim.events._id.edit")} exact>
                <EventEdit
                  key={itemUid}
                  initialCollection={item.collectionUid}
                  item={item}
                  collections={cachedCollections}
                  onSave={onItemSave}
                  onDelete={onItemDelete}
                  onCancel={onCancel}
                  history={history}
                />
              </Route>
              <Route path={routeResolver.getRoute("pim.events._id.duplicate")} exact>
                <EventEdit
                  key={itemUid}
                  initialCollection={item.collectionUid}
                  item={item}
                  collections={cachedCollections}
                  onSave={onItemSave}
                  onDelete={onItemDelete}
                  onCancel={onCancel}
                  history={history}
                  duplicate
                />
              </Route>
              <Route path={routeResolver.getRoute("pim.events._id")} exact>
                <div className="mb-4 flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      history.push(
                        routeResolver.getRoute("pim.events._id.log", { itemUid: getItemNavigationUid(item) })
                      )
                    }
                  >
                    <HistoryIcon />
                    Change History
                  </Button>

                  <Button
                    variant="outline"
                    disabled={readOnly}
                    onClick={() =>
                      history.push(
                        routeResolver.getRoute("pim.events._id.duplicate", { itemUid: getItemNavigationUid(item) })
                      )
                    }
                  >
                    <CopyIcon />
                    Duplicate
                  </Button>

                  <Button
                    disabled={readOnly}
                    onClick={() =>
                      history.push(
                        routeResolver.getRoute("pim.events._id.edit", { itemUid: getItemNavigationUid(item) })
                      )
                    }
                  >
                    <PencilIcon />
                    Edit
                  </Button>
                </div>
                <Event item={item} />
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

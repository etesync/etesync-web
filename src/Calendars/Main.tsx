// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { Switch, Route, useHistory, useLocation, useRouteMatch } from "react-router";
import { useSelector } from "react-redux";
import type { View } from "react-big-calendar";
import { PanelLeftIcon } from "lucide-react";
import ICAL from "ical.js";
import * as uuid from "uuid";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

import { EventType, type PimType } from "../pim-types";
import { useCredentials } from "../credentials";
import { useItems, useCollections } from "../etebase-helpers";
import { routeResolver } from "../App";
import Calendar, { ToolbarStartContext } from "./Calendar";
import CalendarSidebar from "./Sidebar";
import EventPreview, { type AnchorRect } from "./Event";
import LoadingIndicator from "../widgets/LoadingIndicator";
import Container from "../widgets/Container";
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
import { pushMessage, setSettings } from "../store/actions";
import { collectionColor, defaultCalendar, icalTimeAt, isWritable, movedEvent } from "./helpers";
import QuickCreate, { type Slot } from "./QuickCreate";
import { getCurrentTimezone } from "../helpers";

const colType = "etebase.vevent";

const decryptCollections = getDecryptCollectionsFunction(colType);
const decryptItems = getDecryptItemsFunction(colType, EventType.parse);

// Kept outside of the component so the calendar stays on the same date when coming back from another page.
let lastDate: Date | undefined;
const emptyHidden: string[] = [];

export interface PreviewLocationState {
  fromCalendar?: boolean;
  anchor?: AnchorRect;
  occurrenceStart?: number;
}

/** Returns the occurrence of a (possibly repeating) event that starts at the given time. */
function occurrenceOf(item: EventType, occurrenceStart?: number) {
  if (occurrenceStart === undefined || !item.isRecurring() || occurrenceStart === item.startDate.toJSDate().getTime()) {
    return item;
  }
  const ret = item.clone();
  const shift = occurrenceStart - item.startDate.toJSDate().getTime();
  const start = ret.startDate.clone();
  const end = ret.endDate.clone();
  start.addDuration(ICAL.Duration.fromSeconds(shift / 1000));
  end.addDuration(ICAL.Duration.fromSeconds(shift / 1000));
  ret.startDate = start;
  ret.endDate = end;
  return ret;
}

export default function CalendarsMain() {
  const [entries, setEntries] = React.useState<Map<string, Map<string, EventType>>>();
  const [cachedCollections, setCachedCollections] = React.useState<CachedCollection[]>();
  const history = useHistory();
  const location = useLocation<PreviewLocationState | undefined>();
  const etebase = useCredentials()!;
  const collections = useCollections(etebase, colType);
  const items = useItems(etebase, colType);
  const dispatch = useAppDispatch();
  const view = (useSelector((state: StoreState) => state.settings.calendarView) as View | undefined) ?? "month";
  const hidden = useSelector((state: StoreState) => state.settings.calendarHidden) ?? emptyHidden;
  const defaultSetting = useSelector((state: StoreState) => state.settings.calendarDefault);
  const [date, setDateState] = React.useState(() => lastDate ?? new Date());
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [slot, setSlot] = React.useState<Slot>();
  const [quickCollection, setQuickCollection] = React.useState<string>();
  const [movedEvents, setMovedEvents] = React.useState<Map<string, EventType>>(new Map());
  const previewMatch = useRouteMatch<{ itemUid: string }>({
    path: routeResolver.getRoute("pim.events._id"),
    exact: true,
  });
  const previewUid = previewMatch && previewMatch.params.itemUid !== "new" ? previewMatch.params.itemUid : undefined;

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

  React.useEffect(() => {
    setMovedEvents(new Map());
  }, [entries]);

  const flatEntries = React.useMemo(() => {
    const ret: EventType[] = [];
    for (const [colUid, col] of entries?.entries() ?? []) {
      if (hidden.includes(colUid)) {
        continue;
      }
      for (const item of col.values()) {
        ret.push(movedEvents.get(getItemNavigationUid(item)) ?? item);
      }
    }
    return ret;
  }, [entries, hidden, movedEvents]);

  const previewItem = React.useMemo(() => {
    if (!previewUid || !entries) {
      return undefined;
    }
    const [colUid, itemUid] = previewUid.split("|");
    return entries.get(colUid)?.get(itemUid);
  }, [previewUid, entries]);

  // Show the event's date when its page is opened directly.
  const shownDirectly = React.useRef<string>(undefined);
  React.useEffect(() => {
    if (previewItem && !location.state?.fromCalendar && shownDirectly.current !== previewUid) {
      shownDirectly.current = previewUid;
      setDate(previewItem.startDate.toJSDate());
    }
  }, [previewItem]);

  const writableCollections = React.useMemo(() => cachedCollections?.filter(isWritable) ?? [], [cachedCollections]);
  const defaultCollectionUid = defaultCalendar(writableCollections, defaultSetting);
  const quickCollectionUid =
    quickCollection && writableCollections.some((x) => x.collection.uid === quickCollection)
      ? quickCollection
      : defaultCollectionUid;

  const draft = React.useMemo(() => {
    if (!slot) {
      return undefined;
    }
    const ret = new EventType();
    ret.summary = "(No title)";
    ret.startDate = icalTimeAt(slot.start, slot.allDay, null);
    ret.endDate = icalTimeAt(slot.end, slot.allDay, null);
    const col = writableCollections.find((x) => x.collection.uid === quickCollectionUid);
    ret.collectionColor = col ? collectionColor(col) : defaultColor;
    return ret;
  }, [slot, quickCollectionUid, writableCollections]);

  if (!entries || !cachedCollections) {
    return <LoadingIndicator className="mx-auto mt-10" />;
  }

  function findCollection(uid: string) {
    return cachedCollections!.find((x) => x.collection.uid === uid);
  }

  async function onItemSave(item: PimType, collectionUid: string, originalItem?: PimType): Promise<void> {
    const collection = collections!.find((x) => x.uid === collectionUid)!;
    if (originalItem && originalItem.collectionUid !== collectionUid) {
      const source = collections!.find((x) => x.uid === originalItem.collectionUid)!;
      const cached = [findCollection(collectionUid), findCollection(originalItem.collectionUid!)];
      if (cached.some((x) => !x || !isWritable(x))) {
        throw new Error("Events can't be moved from or to a read-only calendar");
      }
      // Created first, so a failure in between leaves a copy behind rather than losing the event.
      await itemSave(etebase, collection, items!, item, collectionUid);
      await itemDelete(etebase, source, items!, originalItem, originalItem.collectionUid!);
      return;
    }
    await itemSave(etebase, collection, items!, item, collectionUid, originalItem);
  }

  async function onItemDelete(item: PimType, collectionUid: string) {
    const collection = collections!.find((x) => x.uid === collectionUid)!;
    await itemDelete(etebase, collection, items!, item, collectionUid);

    history.replace(routeResolver.getRoute("pim.events"));
  }

  function closeOverlay() {
    if (location.state?.fromCalendar) {
      history.goBack();
    } else {
      history.replace(routeResolver.getRoute("pim.events"));
    }
  }

  function openPreview(item: EventType, e: React.SyntheticEvent) {
    const rect = (e.currentTarget ?? e.target) as Element | null;
    const box = rect?.getBoundingClientRect?.();
    const state: PreviewLocationState = {
      fromCalendar: true,
      anchor: box ? { x: box.x, y: box.y, width: box.width, height: box.height } : undefined,
      occurrenceStart: item.startDate.toJSDate().getTime(),
    };
    const route = routeResolver.getRoute("pim.events._id", { itemUid: getItemNavigationUid(item) });
    if (previewUid) {
      history.replace(route, state);
    } else {
      history.push(route, state);
    }
  }

  function openQuickCreate(newSlot: Slot) {
    if (writableCollections.length === 0) {
      return;
    }
    if (previewUid) {
      history.replace(routeResolver.getRoute("pim.events"));
    }
    setQuickCollection(undefined);
    setSlot(newSlot);
  }

  async function quickSave(title: string) {
    const event = new EventType();
    const timezone = getCurrentTimezone();
    event.uid = uuid.v4();
    event.summary = title;
    event.startDate = icalTimeAt(slot!.start, slot!.allDay, timezone);
    event.endDate = icalTimeAt(slot!.end, slot!.allDay, timezone);
    event.component.updatePropertyWithValue("last-modified", ICAL.Time.now());
    await onItemSave(event, quickCollectionUid!);
    setSlot(undefined);
  }

  function quickMoreOptions(title: string) {
    const end = slot!.allDay ? new Date(slot!.end.getTime() - 24 * 60 * 60 * 1000) : slot!.end;
    history.push(routeResolver.getRoute("pim.events.new"), {
      start: slot!.start,
      end,
      allDay: slot!.allDay,
      title,
      collectionUid: quickCollectionUid,
      fromCalendar: true,
    });
    setSlot(undefined);
  }

  async function moveEvent(move: { event: EventType; start: Date; end: Date; allDay: boolean }) {
    const master = entries!.get(move.event.collectionUid!)?.get(move.event.itemUid!);
    if (!master) {
      return;
    }
    const navUid = getItemNavigationUid(master);
    const moved = movedEvent(master, move.start, move.end, move.allDay);
    setMovedEvents((prev) => new Map(prev).set(navUid, moved));
    try {
      await onItemSave(moved, master.collectionUid!, master);
    } catch (e) {
      setMovedEvents((prev) => {
        const ret = new Map(prev);
        ret.delete(navUid);
        return ret;
      });
      dispatch(
        pushMessage({
          message: `Could not move event: ${e instanceof Error ? e.message : e}`,
          severity: "error",
        })
      );
    }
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
    items,
    hidden,
    onToggleCollection: toggleCollection,
  };

  function renderPreview() {
    if (!previewUid) {
      return null;
    }
    const collection = previewItem && findCollection(previewItem.collectionUid!);
    if (!previewItem || !collection) {
      return <PageNotFound />;
    }
    const navUid = getItemNavigationUid(previewItem);
    return (
      <EventPreview
        key={previewUid}
        item={occurrenceOf(previewItem, location.state?.occurrenceStart)}
        collection={collection}
        readOnly={!isWritable(collection)}
        anchor={location.state?.anchor}
        onClose={closeOverlay}
        onEdit={() =>
          history.replace(routeResolver.getRoute("pim.events._id.edit", { itemUid: navUid }), {
            fromCalendar: location.state?.fromCalendar,
          })
        }
        onDuplicate={() =>
          history.replace(routeResolver.getRoute("pim.events._id.duplicate", { itemUid: navUid }), {
            fromCalendar: location.state?.fromCalendar,
          })
        }
        onHistory={() => history.push(routeResolver.getRoute("pim.events._id.log", { itemUid: navUid }))}
        onDelete={() => onItemDelete(previewItem, previewItem.collectionUid!)}
      />
    );
  }

  const calendarView = (
    <>
      <aside
        aria-label="Calendars"
        className="hidden w-60 shrink-0 overflow-y-auto border-r bg-background p-3 lg:block"
      >
        <CalendarSidebar {...sidebarProps} onDateChange={setDate} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-4">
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
            onItemClick={openPreview}
            onSlotClick={openQuickCreate}
            canModify={(event) => {
              const col = findCollection(event.collectionUid!);
              return !!col && isWritable(col);
            }}
            onEventMove={moveEvent}
            draft={draft}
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
      <PimFab onClick={() => history.push(routeResolver.getRoute("pim.events.new"), { fromCalendar: true })} />
      {renderPreview()}
      {slot && (
        <QuickCreate
          key={`${slot.start.getTime()}-${slot.end.getTime()}`}
          slot={slot}
          collections={writableCollections}
          collectionUid={quickCollectionUid!}
          onCollectionChange={setQuickCollection}
          onSave={quickSave}
          onMoreOptions={quickMoreOptions}
          onClose={() => setSlot(undefined)}
        />
      )}
    </>
  );

  function renderEditor(params: { itemUid?: string }, path: string) {
    if (path === routeResolver.getRoute("pim.events.new")) {
      return (
        <EventEdit
          collections={writableCollections}
          initialCollection={defaultCollectionUid}
          onSave={onItemSave}
          onDelete={onItemDelete}
          onClose={closeOverlay}
          history={history}
        />
      );
    }
    const [colUid, itemUid] = params.itemUid!.split("|");
    const item = entries!.get(colUid)?.get(itemUid);
    if (!item) {
      return <PageNotFound />;
    }
    const duplicate = path === routeResolver.getRoute("pim.events._id.duplicate");
    const itemCollection = findCollection(colUid)!;
    const readOnly = !duplicate && !isWritable(itemCollection);
    return (
      <EventEdit
        key={`${itemUid}${duplicate}`}
        initialCollection={readOnly || isWritable(itemCollection) ? item.collectionUid : defaultCollectionUid}
        item={item}
        readOnly={readOnly}
        collections={readOnly ? [itemCollection] : writableCollections}
        onSave={onItemSave}
        onDelete={onItemDelete}
        onClose={closeOverlay}
        history={history}
        duplicate={duplicate}
      />
    );
  }

  return (
    <Switch>
      <Route
        path={routeResolver.getRoute("pim.events._id.log")}
        render={({ match }) => {
          // We have this path outside because we don't want the item existing check
          const [colUid, itemUid] = match.params.itemUid!.split("|");
          const cachedCollection = findCollection(colUid);
          return (
            <div className="min-w-0 flex-1 overflow-y-auto">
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
          routeResolver.getRoute("pim.events.new"),
          routeResolver.getRoute("pim.events._id.edit"),
          routeResolver.getRoute("pim.events._id.duplicate"),
          routeResolver.getRoute("pim.events._id"),
          routeResolver.getRoute("pim.events"),
        ]}
        exact
        render={({ match }) => (
          <>
            {calendarView}
            {match.path !== routeResolver.getRoute("pim.events") &&
              match.path !== routeResolver.getRoute("pim.events._id") &&
              renderEditor(match.params as { itemUid?: string }, match.path)}
          </>
        )}
      />
      <PageNotFoundRoute container />
    </Switch>
  );
}

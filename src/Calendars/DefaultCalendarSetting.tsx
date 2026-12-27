// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import type * as Etebase from "etebase";
import { useSelector } from "react-redux";

import { useCollections } from "../etebase-helpers";
import { type CachedCollection, getDecryptCollectionsFunction } from "../Pim/helpers";
import { type StoreState, useAppDispatch } from "../store";
import { setSettings } from "../store/actions";
import { defaultCalendar, isWritable } from "./helpers";
import { CollectionSelect } from "./QuickCreate";

const decryptCollections = getDecryptCollectionsFunction("etebase.vevent");

export default function DefaultCalendarSetting(props: { etebase: Etebase.Account; labelledBy: string }) {
  const collections = useCollections(props.etebase, "etebase.vevent");
  const setting = useSelector((state: StoreState) => state.settings.calendarDefault);
  const dispatch = useAppDispatch();
  const [writable, setWritable] = React.useState<CachedCollection[]>();

  React.useEffect(() => {
    if (collections) {
      decryptCollections(collections).then((x) => setWritable(x.filter(isWritable)));
    }
  }, [collections]);

  if (!writable) {
    return null;
  }
  if (writable.length === 0) {
    return <p className="text-sm text-muted-foreground">No calendars you can add events to</p>;
  }
  return (
    <CollectionSelect
      aria-labelledby={props.labelledBy}
      collections={writable}
      value={defaultCalendar(writable, setting)!}
      onChange={(uid) => dispatch(setSettings({ calendarDefault: uid }))}
      className="w-full sm:w-60"
    />
  );
}

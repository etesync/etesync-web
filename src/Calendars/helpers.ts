// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import * as Etebase from "etebase";
import Color from "color";
import moment from "moment";
import type { View } from "react-big-calendar";

import { type CachedCollection, defaultColor } from "../Pim/helpers";

export function textColorFor(background: string) {
  try {
    return Color(background).isLight() ? "#1c1917" : "#ffffff";
  } catch {
    return undefined;
  }
}

export function collectionColor(collection: CachedCollection) {
  return collection.metadata.color || defaultColor;
}

export function isWritable(collection: CachedCollection) {
  return collection.collection.accessLevel !== Etebase.CollectionAccessLevel.ReadOnly;
}

export const AGENDA_LENGTH = 30;

export function visibleRange(date: Date, view: View): { from: Date; to: Date } {
  const m = moment(date);
  switch (view) {
    case "day":
      return { from: m.clone().startOf("day").toDate(), to: m.clone().endOf("day").toDate() };
    case "week":
    case "work_week":
      return { from: m.clone().startOf("week").toDate(), to: m.clone().endOf("week").toDate() };
    case "agenda":
      return {
        from: m.clone().startOf("day").toDate(),
        to: m
          .clone()
          .add(AGENDA_LENGTH - 1, "days")
          .endOf("day")
          .toDate(),
      };
    default:
      return { from: m.clone().startOf("month").toDate(), to: m.clone().endOf("month").toDate() };
  }
}

const phoneQuery = "(max-width: 639px)";

export function useIsPhone() {
  const [isPhone, setIsPhone] = React.useState(() => window.matchMedia(phoneQuery).matches);
  React.useEffect(() => {
    const query = window.matchMedia(phoneQuery);
    const onChange = () => setIsPhone(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return isPhone;
}

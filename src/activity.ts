// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

const activities = new Map<number, string>();
const listeners = new Set<() => void>();
let nextId = 0;
let latest: string | undefined;

function notify() {
  latest = Array.from(activities.values()).pop();
  for (const listener of listeners) {
    listener();
  }
}

export function startActivity(message: string) {
  const id = nextId++;
  activities.set(id, message);
  notify();
  return {
    update(newMessage: string) {
      if (activities.has(id)) {
        activities.delete(id);
        activities.set(id, newMessage);
        notify();
      }
    },
    done() {
      if (activities.delete(id)) {
        notify();
      }
    },
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useActivity() {
  return React.useSyncExternalStore(subscribe, () => latest);
}

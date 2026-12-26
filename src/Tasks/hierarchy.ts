// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type { TaskType } from "../pim-types";

export function childrenOf(tasks: TaskType[], uid: string) {
  return tasks.filter((x) => x.relatedTo === uid);
}

function selfAndDescendants(tasks: TaskType[], uid: string) {
  const ret = new Set([uid]);
  const queue = [uid];
  while (queue.length > 0) {
    const cur = queue.pop()!;
    for (const child of childrenOf(tasks, cur)) {
      if (!ret.has(child.uid)) {
        ret.add(child.uid);
        queue.push(child.uid);
      }
    }
  }
  return ret;
}

/** Tasks of the collection that can be the parent of the task with this uid without creating a cycle. */
export function parentCandidates(tasks: TaskType[], collectionUid: string, uid: string) {
  const inCollection = tasks.filter((x) => x.collectionUid === collectionUid);
  const excluded = selfAndDescendants(inCollection, uid);
  return inCollection
    .filter((x) => !excluded.has(x.uid))
    .sort((a, b) => {
      if (!!a.finished !== !!b.finished) {
        return a.finished ? 1 : -1;
      }
      return (a.title ?? "").localeCompare(b.title ?? "");
    });
}

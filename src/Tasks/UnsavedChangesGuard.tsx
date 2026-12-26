// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { useHistory } from "react-router";
import type { Location } from "history";

import ConfirmationDialog from "../widgets/ConfirmationDialog";

interface PropsType {
  shouldBlock: () => boolean;
}

/** Asks before leaving the current route (or the page) while shouldBlock() is true. */
export default function UnsavedChangesGuard(props: PropsType) {
  const history = useHistory();
  const [pending, setPending] = React.useState<{ location: Location; action: string }>();
  const [generation, setGeneration] = React.useState(0);
  const shouldBlockRef = React.useRef(props.shouldBlock);
  shouldBlockRef.current = props.shouldBlock;
  const unblockRef = React.useRef<() => void>(undefined);

  React.useEffect(() => {
    const unblock = history.block((location, action) => {
      if (!shouldBlockRef.current()) {
        return undefined;
      }
      setPending({ location, action });
      return false;
    });
    unblockRef.current = unblock;

    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (shouldBlockRef.current()) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      unblock();
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [history, generation]);

  function discard() {
    const target = pending!;
    setPending(undefined);
    unblockRef.current?.();
    if (target.action === "REPLACE") {
      history.replace(target.location);
    } else {
      history.push(target.location);
    }
    setGeneration((x) => x + 1);
  }

  return (
    <ConfirmationDialog
      title="Discard unsaved changes?"
      labelOk="Discard"
      destructive
      open={!!pending}
      onOk={discard}
      onCancel={() => setPending(undefined)}
    >
      You have changes to this task that haven't been saved.
    </ConfirmationDialog>
  );
}

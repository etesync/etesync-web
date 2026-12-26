// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { useStore } from "react-redux";

import type { StoreState } from "../store";
import LoadingIndicator from "./LoadingIndicator";

export default function SyncLoadingIndicator(props: { message?: string }) {
  const store = useStore<StoreState>();
  const [firstSync] = React.useState(() => !store.getState().sync.general?.stoken);

  return (
    <div className="flex flex-col items-center gap-4 pt-10 text-center">
      <LoadingIndicator />
      <p role="status" className="text-muted-foreground">
        {props.message}
      </p>
      {firstSync && (
        <p className="max-w-sm text-sm text-muted-foreground">
          The first sync downloads and decrypts all of your data. Future syncs will be faster.
        </p>
      )}
    </div>
  );
}

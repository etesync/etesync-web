// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import LoadingIndicator from "./LoadingIndicator";

export default function SyncLoadingIndicator(props: { message?: string }) {
  return (
    <div className="flex flex-col items-center gap-4 pt-10 text-center">
      <LoadingIndicator />
      <p role="status" className="text-muted-foreground">
        {props.message}
      </p>
    </div>
  );
}

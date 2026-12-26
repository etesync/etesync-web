// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

export const PrettyError = React.memo((props: { error: Error }) => (
  <div className="grid min-w-0 gap-2">
    <pre className="font-mono text-sm font-bold whitespace-pre-wrap break-words">{props.error.message}</pre>
    {props.error.stack && (
      <pre className="max-h-96 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">{props.error.stack}</pre>
    )}
  </div>
));

export default PrettyError;

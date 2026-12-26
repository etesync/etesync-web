// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as Etebase from "etebase";

import { cn } from "@/lib/utils";

interface PropsType {
  publicKey: Uint8Array;
  className?: string;
}

export default function PrettyFingerprint(props: PropsType) {
  const prettyFingerprint = Etebase.getPrettyFingerprint(props.publicKey);

  return (
    <pre
      className={cn(
        "w-fit max-w-full overflow-x-auto rounded-lg border bg-muted px-4 py-3 font-mono text-sm leading-relaxed tracking-wider",
        props.className
      )}
    >
      {prettyFingerprint}
    </pre>
  );
}

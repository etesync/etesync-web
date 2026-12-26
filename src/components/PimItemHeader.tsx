// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";
import Color from "color";

function isLight(color: string) {
  try {
    return Color(color).isLight();
  } catch {
    return true;
  }
}

export default function PimItemHeader(props: {
  text: string;
  backgroundColor?: string;
  children?: React.ReactNode;
  rightItem?: React.ReactNode;
}) {
  let style: React.CSSProperties | undefined;
  if (props.backgroundColor) {
    style = { backgroundColor: props.backgroundColor, color: isLight(props.backgroundColor) ? "#1c1917" : "#ffffff" };
  }

  return (
    <div className="flex items-start justify-between gap-4 bg-header p-4 text-header-foreground" style={style}>
      <div className="min-w-0">
        <h2 className="my-2 text-2xl font-semibold break-words">{props.text}</h2>
        <div className="text-sm opacity-90">{props.children}</div>
      </div>
      {props.rightItem}
    </div>
  );
}

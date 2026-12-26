// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";

import { cn } from "@/lib/utils";

interface PropsType {
  color: string;
  size?: number | string;
  style?: React.CSSProperties;
  className?: string;
}

export default function ColorBox(props: PropsType) {
  const size = props.size ?? 64;
  const style = { ...props.style, backgroundColor: props.color, width: size, height: size };
  return <div className={cn("shrink-0 rounded-full", props.className)} style={style} />;
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { cn } from "@/lib/utils";

const avatarColors = [
  "#f44336",
  "#e91e63",
  "#9c27b0",
  "#673ab7",
  "#3f51b5",
  "#2196f3",
  "#039be5",
  "#00acc1",
  "#009688",
  "#43a047",
  "#7cb342",
  "#afb42b",
  "#f9a825",
  "#ffa000",
  "#fb8c00",
  "#ff5722",
];

export function avatarColor(seed: string | undefined) {
  if (!seed) {
    return avatarColors[0];
  }
  let sum = 0;
  for (let i = 0; i < seed.length; i++) {
    sum += seed.charCodeAt(i);
  }
  return avatarColors[sum % avatarColors.length];
}

export function initials(name: string | undefined) {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "?";
  }
  const first = Array.from(words[0])[0] ?? "";
  const last = words.length > 1 ? (Array.from(words[words.length - 1])[0] ?? "") : "";
  return (first + last).toUpperCase();
}

const sizes = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-16 text-xl",
  xl: "size-24 text-3xl",
};

interface PropsType {
  name: string | undefined;
  seed?: string;
  src?: string;
  size?: keyof typeof sizes;
  className?: string;
}

export const Avatar = React.memo(function Avatar(props: PropsType) {
  const { name, seed, src, size = "md", className } = props;
  const [imageFailed, setImageFailed] = React.useState(false);

  if (src && !imageFailed) {
    return (
      <img
        src={src}
        alt=""
        className={cn("shrink-0 rounded-full object-cover", sizes[size], className)}
        onError={() => setImageFailed(true)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-medium text-white select-none",
        sizes[size],
        className
      )}
      style={{ backgroundColor: avatarColor(seed ?? name) }}
    >
      {initials(name)}
    </span>
  );
});

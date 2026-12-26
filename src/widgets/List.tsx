// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { cn } from "@/lib/utils";
import ExternalLink from "./ExternalLink";

export function List({ className, dense: _dense, ...props }: React.ComponentProps<"ul"> & { dense?: boolean }) {
  return <ul className={cn("py-1", className)} {...props} />;
}

export function ListSubheader({ className, ...props }: React.ComponentProps<"li">) {
  return <li className={cn("px-4 pt-3 pb-1 text-sm font-medium text-muted-foreground", className)} {...props} />;
}

export const ListDivider = React.memo(function ListDivider(props: { inset?: boolean }) {
  return <li aria-hidden className={cn("my-1 h-px bg-border", props.inset && "ml-16")} />;
});

interface ListItemPropsType {
  leftIcon?: React.ReactElement;
  rightIcon?: React.ReactElement;
  style?: React.CSSProperties;
  className?: string;
  primaryText?: string;
  secondaryText?: React.ReactNode;
  children?: React.ReactNode;
  onClick?: () => void;
  href?: string;
  insetChildren?: boolean;
  nestedItems?: React.ReactNode[];
  selected?: boolean;
  secondaryTextColor?: "error" | "muted" | "textSecondary";
  secondaryAction?: React.ReactNode;
}

export const ListItem = React.memo(function ListItem(props: ListItemPropsType) {
  const {
    leftIcon,
    rightIcon,
    primaryText,
    secondaryText,
    children,
    onClick,
    href,
    style,
    className,
    insetChildren,
    nestedItems,
    selected,
    secondaryTextColor,
    secondaryAction,
  } = props;

  const content = (
    <>
      {leftIcon && <span className="flex w-10 shrink-0 text-muted-foreground [&_svg]:size-5">{leftIcon}</span>}
      <span className={cn("flex min-w-0 flex-1 flex-col", insetChildren && !leftIcon && "pl-10")}>
        {primaryText && <span className="truncate">{primaryText}</span>}
        {secondaryText && (
          <span
            className={cn(
              "truncate text-sm",
              secondaryTextColor === "error" ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {secondaryText}
          </span>
        )}
        {children}
      </span>
      {rightIcon && <span className="flex shrink-0 pl-2 text-muted-foreground [&_svg]:size-5">{rightIcon}</span>}
    </>
  );

  const rowClass = cn(
    "flex w-full min-h-12 items-center px-4 py-2 text-left text-foreground",
    (onClick || href) &&
      "cursor-pointer outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50",
    selected && "bg-accent",
    secondaryAction && "pr-14",
    className
  );

  let row: React.ReactNode;
  if (href) {
    row = (
      <ExternalLink href={href} className={cn(rowClass, "no-underline")} style={style}>
        {content}
      </ExternalLink>
    );
  } else if (onClick) {
    row = (
      <button type="button" className={rowClass} style={style} onClick={onClick}>
        {content}
      </button>
    );
  } else {
    row = (
      <div className={rowClass} style={style}>
        {content}
      </div>
    );
  }

  return (
    <>
      <li className="relative">
        {row}
        {secondaryAction && (
          <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center">{secondaryAction}</span>
        )}
      </li>
      {nestedItems && <ul className="pl-8">{nestedItems}</ul>}
    </>
  );
});

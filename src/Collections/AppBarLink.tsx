// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type * as React from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

export default function AppBarLink(props: { to: string; label: string; children: React.ReactNode }) {
  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className="text-inherit no-underline hover:bg-black/10 hover:text-inherit dark:hover:bg-white/10 [&_svg:not([class*='size-'])]:size-5"
    >
      <Link to={props.to} aria-label={props.label} title={props.label}>
        {props.children}
      </Link>
    </Button>
  );
}

export function AppBarButton(props: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="hover:text-inherit [&_svg:not([class*='size-'])]:size-5"
      aria-label={props.label}
      title={props.label}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      {props.children}
    </Button>
  );
}

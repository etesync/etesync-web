// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import MuiMenu, { type MenuProps } from "@material-ui/core/Menu";
import type { PopoverOrigin } from "@material-ui/core/Popover";

const anchorOrigin: PopoverOrigin = {
  vertical: "bottom",
  horizontal: "right",
};

const transferOrigin: PopoverOrigin = {
  vertical: "top",
  horizontal: "right",
};

export default function Menu(props: MenuProps) {
  return (
    <MuiMenu
      getContentAnchorEl={null}
      anchorOrigin={anchorOrigin}
      transformOrigin={transferOrigin}
      {...props}
    />
  );
}
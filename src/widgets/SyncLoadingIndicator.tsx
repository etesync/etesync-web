// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import Typography from "@material-ui/core/Typography";

import LoadingIndicator from "./LoadingIndicator";

export default function SyncLoadingIndicator(props: { message?: string }) {
  return (
    <div style={{ textAlign: "center" }}>
      <LoadingIndicator style={{ display: "block", margin: "40px auto 16px" }} />
      {props.message && <Typography color="textSecondary">{props.message}</Typography>}
    </div>
  );
}

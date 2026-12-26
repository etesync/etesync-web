// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { IntegrityError } from "etebase";
import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import PrettyError from "../widgets/PrettyError";

interface PropsType {
  children: React.ReactNode | React.ReactNode[];
}

class ErrorBoundary extends React.Component<PropsType> {
  public state: {
    error?: Error;
  };

  constructor(props: PropsType) {
    super(props);
    this.state = {};
  }

  public componentDidCatch(error: Error, _info: any) {
    this.setState({ error });
  }

  public render() {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    const integrityError = error instanceof IntegrityError;
    return (
      <div className="mx-auto grid w-full max-w-3xl gap-4 p-4 sm:py-8">
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{integrityError ? "Integrity Error" : "Something went wrong!"}</AlertTitle>
          {integrityError && (
            <AlertDescription>
              Please log out from the menu, refresh the page and try again, and if the problem persists, contact
              support.
            </AlertDescription>
          )}
        </Alert>
        {integrityError ? (
          <pre className="overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">{error.message}</pre>
        ) : (
          <PrettyError error={error} />
        )}
      </div>
    );
  }
}

export default ErrorBoundary;

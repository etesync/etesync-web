// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { Route } from "react-router";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import Container from "./widgets/Container";
import { routeResolver } from "./App";

export function PageNotFoundRoute(props: { container?: boolean }) {
  return (
    <Route path="*">
      {props.container ? (
        <Container className="max-w-xl">
          <PageNotFound />
        </Container>
      ) : (
        <PageNotFound />
      )}
    </Route>
  );
}

export default function PageNotFound() {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <h1 className="text-2xl font-semibold">404 · Page not found</h1>
      <p className="text-muted-foreground">The page you were looking for doesn't exist or has been removed.</p>
      <Button asChild variant="outline" className="mt-2 text-foreground">
        <Link to={routeResolver.getRoute("home")}>Go home</Link>
      </Button>
    </div>
  );
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import ExternalLink from "./widgets/ExternalLink";
import LoginForm from "./components/LoginForm";

import { login } from "./store/actions";

import * as Etebase from "etebase";

import * as C from "./constants";

import logo from "./images/logo.svg";
import SignedPagesBadge from "./images/signed-pages-badge.svg";
import { useCredentials } from "./credentials";
import LoadingIndicator from "./widgets/LoadingIndicator";
import { startTask } from "./helpers";
import { Redirect, useLocation } from "react-router";
import { routeResolver } from "./App";
import { Link } from "react-router-dom";
import { useAppDispatch } from "./store";

export function AuthLayout(props: {
  title: string;
  subtitle: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center px-4 py-8 sm:py-12">
      <div className="flex w-full max-w-md flex-col gap-6">
        <div className="flex flex-col gap-6 rounded-xl border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <img alt="EteSync logo" src={logo} className="size-14" />
            <div className="grid gap-1">
              <h1 className="text-2xl font-semibold">{props.title}</h1>
              <p className="text-sm text-muted-foreground">{props.subtitle}</p>
            </div>
          </div>
          {props.children}
        </div>
        {props.footer}
      </div>
    </div>
  );
}

export const authLinkClass = "font-medium text-link hover:underline";

export default function LoginPage() {
  const credentials = useCredentials();
  const dispatch = useAppDispatch();
  const location = useLocation();
  const [loading, setLoading] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<Error>();

  if (credentials) {
    return <Redirect to={{ pathname: routeResolver.getRoute("wizard"), state: location.state }} />;
  }

  async function onFormSubmit(username: string, password: string, serviceApiUrl?: string) {
    try {
      setLoading(true);
      setFetchError(undefined);
      const etebase = await startTask(async () => {
        return await Etebase.Account.login(username, password, serviceApiUrl ?? C.defaultServerUrl);
      });
      dispatch(login(etebase));
    } catch (e) {
      console.log(e);
      if (e instanceof Etebase.HttpError && e.status === 404) {
        setFetchError(new Error("Etebase server not found: are you sure the server URL is correct?"));
      } else {
        setFetchError(e);
      }
    } finally {
      setLoading(false);
    }
  }

  if (credentials === undefined) {
    return <LoadingIndicator className="mx-auto mt-10" />;
  }

  const footerLinkClass = "text-muted-foreground hover:text-foreground hover:underline";

  return (
    <AuthLayout
      title="Log in to EteSync"
      subtitle={
        <>
          Don't have an account?{" "}
          <Link to={routeResolver.getRoute("signup")} className={authLinkClass}>
            Create an account
          </Link>
        </>
      }
      footer={
        <div className="flex flex-col items-center gap-4 text-sm">
          <ExternalLink href="https://www.etesync.com/faq/#signed-pages">
            <img alt="SignedPages badge" src={SignedPagesBadge} />
          </ExternalLink>
          <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            <ExternalLink className={footerLinkClass} href={C.homePage}>
              The EteSync Website
            </ExternalLink>
            <ExternalLink className={footerLinkClass} href={`${C.faq}#web-client`}>
              Is the web client safe to use?
            </ExternalLink>
            <ExternalLink className={footerLinkClass} href={C.sourceCode}>
              Source code
            </ExternalLink>
          </nav>
        </div>
      }
    >
      <LoginForm onSubmit={onFormSubmit} loading={loading} error={fetchError} />
    </AuthLayout>
  );
}

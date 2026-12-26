// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import type * as Etebase from "etebase";
import { Redirect, useLocation } from "react-router";
import { CircleAlertIcon, RefreshCwIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import { routeResolver } from "./App";

import Container from "./widgets/Container";
import LoadingIndicator from "./widgets/LoadingIndicator";
import SyncLoadingIndicator from "./widgets/SyncLoadingIndicator";
import Wizard, { WizardNavigationBar, type PagePropsType } from "./widgets/Wizard";

import { SyncManager } from "./sync/SyncManager";

import { store } from "./store";
import { useCredentials } from "./credentials";

import wizardWelcome from "./images/wizard-welcome.svg";
import wizardCreate from "./images/wizard-create.svg";

interface LocationState {
  from: {
    pathname: string;
  };
}

const wizardPages = [
  (props: PagePropsType) => (
    <>
      <WizardStep
        title="Welcome to EteSync!"
        description="Please follow these few quick steps to help you get started."
      >
        <img alt="" src={wizardWelcome} className="mt-4 w-full max-w-md" />
      </WizardStep>
      <WizardNavigationBar {...props} />
    </>
  ),
  (props: PagePropsType) => <SetupCollectionsPage {...props} />,
];

function WizardStep(props: { title: string; description: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
      <h2 className="text-2xl font-semibold">{props.title}</h2>
      <p className="max-w-2xl text-muted-foreground">{props.description}</p>
      {props.children}
    </div>
  );
}

function SetupCollectionsPage(props: PagePropsType) {
  const etebase = useCredentials()!;
  const [error, setError] = React.useState<Error>();
  const [loading, setLoading] = React.useState(false);
  async function onNext() {
    setLoading(true);
    try {
      const colMgr = etebase.getCollectionManager();
      const types = [
        ["etebase.vcard", "My Contacts"],
        ["etebase.vevent", "My Calendar"],
        ["etebase.vtodo", "My Tasks"],
      ];
      for (const [type, name] of types) {
        const meta: Etebase.ItemMetadata = {
          name,
          mtime: Date.now(),
        };
        const collection = await colMgr.create(type, meta, "");
        await colMgr.upload(collection);
      }

      props.next?.();
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }

  const next = loading ? undefined : onNext;
  return (
    <>
      <WizardStep
        title="Setup Collections"
        description={
          <>
            In order to start using EteSync you need to create collections to store your data. Clicking <i>Finish</i>{" "}
            below will create a default calendar, address book and a task list for you.
          </>
        }
      >
        {loading ? (
          <LoadingIndicator className="my-10" />
        ) : error ? (
          <div className="mt-4 flex w-full max-w-md flex-col items-center gap-3">
            <Alert variant="destructive" className="text-left">
              <CircleAlertIcon />
              <AlertDescription>{error.message}</AlertDescription>
            </Alert>
            <Button variant="outline" onClick={props.next}>
              Skip
            </Button>
          </div>
        ) : (
          <img alt="" src={wizardCreate} className="mt-4 w-full max-w-md" />
        )}
      </WizardStep>
      <WizardNavigationBar {...props} next={next} />
    </>
  );
}

export default function WizardPage() {
  const [tryCount, setTryCount] = React.useState(0);
  const [ranWizard, setRanWizard] = React.useState(false);
  const [syncError, setSyncError] = React.useState<Error>();
  const etebase = useCredentials();
  const location = useLocation();
  const [loading, setLoading] = React.useState(true);
  const [progress, setProgress] = React.useState<string>();

  React.useEffect(() => {
    setLoading(true);
    setSyncError(undefined);
    setProgress(undefined);
    (async () => {
      const syncManager = SyncManager.getManager(etebase!);
      const sync = syncManager.sync(true, setProgress);
      try {
        await sync;

        const cachedCollection = store.getState().cache.collections;
        // XXX new account - though should change test to see if there are any PIM types
        if (cachedCollection.size > 0) {
          setRanWizard(true);
        }
      } catch (e) {
        setSyncError(e);
      }
      setLoading(false);
    })();
  }, [tryCount]);

  if (syncError) {
    return (
      <Container className="max-w-xl">
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <CircleAlertIcon className="size-10 text-destructive" />
          <h2 className="text-xl font-semibold">Important</h2>
          <p className="text-muted-foreground">{syncError?.message}</p>
          <Button onClick={() => setTryCount(tryCount + 1)}>
            <RefreshCwIcon />
            Retry
          </Button>
        </div>
      </Container>
    );
  }

  if (loading) {
    return <SyncLoadingIndicator message={progress} />;
  }

  if (!ranWizard) {
    return <Wizard pages={wizardPages} onFinish={() => setRanWizard(true)} />;
  }

  const { from } = (location.state as LocationState) || { from: { pathname: routeResolver.getRoute("home") } };
  return <Redirect to={from.pathname} />;
}

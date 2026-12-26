// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { Switch, Route, Redirect } from "react-router";

import * as Etebase from "etebase";
import { CheckIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import { useCredentials } from "../credentials";
import { routeResolver } from "../App";
import LoadingIndicator from "../widgets/LoadingIndicator";

import AppBarOverride from "../widgets/AppBarOverride";
import Container from "../widgets/Container";
import ConfirmationDialog from "../widgets/ConfirmationDialog";
import PrettyFingerprint from "../widgets/PrettyFingerprint";

async function loadInvitations(etebase: Etebase.Account) {
  const ret: Etebase.SignedInvitation[] = [];
  const invitationManager = etebase.getInvitationManager();

  let iterator: string | null = null;
  let done = false;
  while (!done) {
    const invitations = await invitationManager.listIncoming({ iterator, limit: 30 });
    iterator = invitations.iterator as string;
    done = invitations.done;

    ret.push(...invitations.data);
  }

  return ret;
}

export default function Invitations() {
  return (
    <Switch>
      <Route path={routeResolver.getRoute("collections.invitations")} exact>
        <Redirect to={routeResolver.getRoute("collections.invitations.incoming")} />
      </Route>
      <Route path={routeResolver.getRoute("collections.invitations.incoming")} exact>
        <InvitationsIncoming />
      </Route>
    </Switch>
  );
}

function InvitationsIncoming() {
  const [invitations, setInvitations] = React.useState<Etebase.SignedInvitation[]>();
  const [chosenInvitation, setChosenInvitation] = React.useState<Etebase.SignedInvitation>();
  const etebase = useCredentials()!;

  React.useEffect(() => {
    loadInvitations(etebase).then(setInvitations);
  }, [etebase]);

  function removeInvitation(invite: Etebase.SignedInvitation) {
    setInvitations(invitations?.filter((x) => x.uid !== invite.uid));
  }

  async function reject(invite: Etebase.SignedInvitation) {
    const invitationManager = etebase.getInvitationManager();
    await invitationManager.reject(invite);
    removeInvitation(invite);
  }

  async function accept(invite: Etebase.SignedInvitation) {
    const invitationManager = etebase.getInvitationManager();
    await invitationManager.accept(invite);
    setChosenInvitation(undefined);
    removeInvitation(invite);
  }

  return (
    <>
      <AppBarOverride title="Incoming Invitations" />
      <Container className="max-w-xl">
        <div>
          <h2 className="text-base font-semibold">Incoming invitations</h2>
          <p className="text-sm text-muted-foreground">Collections other users have shared with you.</p>
        </div>
        {invitations ? (
          invitations.length > 0 ? (
            <ul className="divide-y overflow-hidden rounded-lg border">
              {invitations.map((invite) => (
                <li key={invite.uid} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate">Invitation from {invite.fromUsername}</p>
                    <p className="text-sm text-muted-foreground">
                      {invite.accessLevel === Etebase.CollectionAccessLevel.ReadOnly
                        ? "Read-only access"
                        : invite.accessLevel === Etebase.CollectionAccessLevel.Admin
                          ? "Admin access"
                          : "Read-write access"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => reject(invite)}>
                      <XIcon />
                      Reject
                    </Button>
                    <Button size="sm" onClick={() => setChosenInvitation(invite)}>
                      <CheckIcon />
                      Accept
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              No invitations
            </p>
          )
        ) : (
          <LoadingIndicator className="mx-auto" />
        )}
      </Container>
      <ConfirmationDialog
        title="Accept invitation"
        labelOk="OK"
        open={!!chosenInvitation}
        onOk={() => accept(chosenInvitation!)}
        onCancel={() => setChosenInvitation(undefined)}
      >
        <div className="grid gap-3">
          <p>Please verify the inviter's security fingerprint to ensure the invitation is secure:</p>
          {chosenInvitation && <PrettyFingerprint publicKey={chosenInvitation.fromPubkey} className="mx-auto" />}
        </div>
      </ConfirmationDialog>
    </>
  );
}

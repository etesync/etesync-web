// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import * as Etebase from "etebase";

import { UserPlusIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { List, ListItem } from "../widgets/List";

import AppBarOverride from "../widgets/AppBarOverride";
import Container from "../widgets/Container";
import LoadingIndicator from "../widgets/LoadingIndicator";
import ConfirmationDialog from "../widgets/ConfirmationDialog";

import { useCredentials } from "../credentials";
import { getCollectionManager } from "../etebase-helpers";
import type { CachedCollection } from "../Pim/helpers";

import CollectionMemberAddDialog from "./CollectionMemberAddDialog";
import { pushMessage } from "../store/actions";
import { useAppDispatch } from "../store";

interface PropsType {
  collection: CachedCollection;
}

export default function CollectionMembers(props: PropsType) {
  const etebase = useCredentials()!;
  const dispatch = useAppDispatch();
  const [members, setMembers] = React.useState<Etebase.CollectionMember[]>();
  const [revokeUser, setRevokeUser] = React.useState<Etebase.CollectionMember | null>(null);
  const [addMemberOpen, setAddMemberOpen] = React.useState(false);
  const [error, setError] = React.useState<Error>();

  const { collection, metadata } = props.collection;

  const revokeUserIsAdmin = revokeUser?.accessLevel === Etebase.CollectionAccessLevel.Admin;

  async function fetchMembers() {
    const colMgr = getCollectionManager(etebase);
    const memberManager = colMgr.getMemberManager(collection);
    try {
      const ret: Etebase.CollectionMember[] = [];
      let iterator: string | null = null;
      let done = false;
      while (!done) {
        const members = await memberManager.list({ iterator, limit: 30 });
        iterator = members.iterator as string;
        done = members.done;

        for (const member of members.data) {
          ret.push(member);
        }
      }
      setMembers(ret);
    } catch (e) {
      setError(e);
    }
  }

  React.useEffect(() => {
    fetchMembers();
  }, []);

  async function onRevokeDo() {
    const colMgr = getCollectionManager(etebase);
    const memberManager = colMgr.getMemberManager(collection);
    await memberManager.remove(revokeUser!.username);
    await fetchMembers();
    setRevokeUser(null);
    dispatch(pushMessage({ message: "Removed member", severity: "success" }));
  }

  async function onMemberAdd(username: string, pubkey: Uint8Array, accessLevel: Etebase.CollectionAccessLevel) {
    const inviteMgr = etebase.getInvitationManager();
    await inviteMgr.invite(collection, username, pubkey, accessLevel);
    await fetchMembers();
    setAddMemberOpen(false);
    dispatch(pushMessage({ message: "Invitation sent", severity: "success" }));
  }

  function accessLevelBadge(member: Etebase.CollectionMember) {
    switch (member.accessLevel) {
      case Etebase.CollectionAccessLevel.Admin:
        return <Badge>Admin</Badge>;
      case Etebase.CollectionAccessLevel.ReadOnly:
        return <Badge variant="secondary">Read only</Badge>;
      default:
        return <Badge variant="outline">Read-write</Badge>;
    }
  }

  return (
    <>
      <AppBarOverride title={`${metadata.name} - Members`} />
      <Container className="max-w-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Members</h2>
            <p className="text-sm text-muted-foreground">People who have access to this collection.</p>
          </div>
          <Button onClick={() => setAddMemberOpen(true)}>
            <UserPlusIcon />
            Invite user
          </Button>
        </div>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error.toString()}</AlertDescription>
          </Alert>
        )}
        {members ? (
          <List className="divide-y overflow-hidden rounded-lg border py-0">
            {members.length > 0 ? (
              members.map((member) => (
                <ListItem
                  key={member.username}
                  onClick={() => setRevokeUser(member)}
                  secondaryAction={<span className="pointer-events-none">{accessLevelBadge(member)}</span>}
                >
                  {member.username}
                </ListItem>
              ))
            ) : (
              <ListItem>No members</ListItem>
            )}
          </List>
        ) : (
          <LoadingIndicator className="mx-auto" />
        )}
      </Container>
      <ConfirmationDialog
        title="Remove member"
        labelOk="OK"
        open={revokeUser !== null}
        onOk={revokeUserIsAdmin ? () => setRevokeUser(null) : onRevokeDo}
        onCancel={() => setRevokeUser(null)}
      >
        {revokeUserIsAdmin ? (
          <p>Revoking admin access is not allowed.</p>
        ) : (
          <div className="grid gap-2">
            <p>Would you like to revoke {revokeUser?.username}'s access?</p>
            <p className="text-muted-foreground">
              Please be advised that a malicious user would potentially be able to retain access to encryption keys.
              Please refer to the FAQ for more information.
            </p>
          </div>
        )}
      </ConfirmationDialog>

      {addMemberOpen && (
        <CollectionMemberAddDialog
          collection={props.collection}
          onOk={onMemberAdd}
          onClose={() => setAddMemberOpen(false)}
        />
      )}
    </>
  );
}

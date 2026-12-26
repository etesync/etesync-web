// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import * as Etebase from "etebase";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import LoadingIndicator from "../widgets/LoadingIndicator";
import PrettyFingerprint from "../widgets/PrettyFingerprint";
import type { CachedCollection } from "../Pim/helpers";
import { useCredentials } from "../credentials";

interface PropsType {
  collection: CachedCollection;
  onOk: (username: string, publicKey: Uint8Array, accessLevel: Etebase.CollectionAccessLevel) => Promise<void> | void;
  onClose: () => void;
}

type Step =
  | { name: "form" }
  | { name: "loading" }
  | { name: "fingerprint"; publicKey: Uint8Array }
  | { name: "inviting"; publicKey: Uint8Array }
  | { name: "error"; message: string };

export default function CollectionMemberAddDialog(props: PropsType) {
  const etebase = useCredentials()!;
  const [addUser, setAddUser] = React.useState("");
  const [readOnly, setReadOnly] = React.useState(false);
  const [step, setStep] = React.useState<Step>({ name: "form" });

  async function onAddRequest(e: React.FormEvent) {
    e.preventDefault();
    setStep({ name: "loading" });
    const inviteMgr = etebase.getInvitationManager();
    try {
      const userProfile = await inviteMgr.fetchUserProfile(addUser);
      setStep({ name: "fingerprint", publicKey: userProfile.pubkey });
    } catch (e) {
      const message =
        e instanceof Etebase.NotFoundError
          ? `User (${addUser}) not found.`
          : `Failed fetching ${addUser}: ${e.message}`;
      setStep({ name: "error", message });
    }
  }

  async function onInvite(publicKey: Uint8Array) {
    setStep({ name: "inviting", publicKey });
    try {
      await props.onOk(
        addUser,
        publicKey,
        readOnly ? Etebase.CollectionAccessLevel.ReadOnly : Etebase.CollectionAccessLevel.ReadWrite
      );
    } catch (e) {
      setStep({ name: "error", message: e.message });
    }
  }

  const { onClose } = props;

  let content: React.ReactNode;
  switch (step.name) {
    case "form":
    case "loading": {
      const loading = step.name === "loading";
      content = (
        <form className="grid gap-4" onSubmit={onAddRequest}>
          <DialogHeader>
            <DialogTitle>Invite user</DialogTitle>
            <DialogDescription>Share this collection with another EteSync user.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="invite-username">Username</Label>
            <Input
              id="invite-username"
              name="addUser"
              placeholder="Username"
              autoFocus
              disabled={loading}
              value={addUser}
              onChange={(ev) => setAddUser(ev.target.value)}
            />
          </div>
          <div className="flex items-start gap-3">
            <Checkbox
              id="invite-read-only"
              checked={readOnly}
              disabled={loading}
              onCheckedChange={(checked) => setReadOnly(checked === true)}
            />
            <div className="grid gap-1">
              <Label htmlFor="invite-read-only">Read only</Label>
              <p className="text-sm text-muted-foreground">Read-only members can see entries but not change them.</p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !addUser.trim()}>
              {loading && <LoadingIndicator size={16} className="text-current" />}
              OK
            </Button>
          </DialogFooter>
        </form>
      );
      break;
    }
    case "fingerprint":
    case "inviting": {
      const inviting = step.name === "inviting";
      content = (
        <>
          <DialogHeader>
            <DialogTitle>Verify security fingerprint</DialogTitle>
            <DialogDescription>
              Verify {addUser}'s security fingerprint to ensure the encryption is secure.
            </DialogDescription>
          </DialogHeader>
          <PrettyFingerprint publicKey={step.publicKey} className="mx-auto" />
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={inviting} onClick={() => onInvite(step.publicKey)}>
              {inviting && <LoadingIndicator size={16} className="text-current" />}
              OK
            </Button>
          </DialogFooter>
        </>
      );
      break;
    }
    case "error": {
      content = (
        <>
          <DialogHeader>
            <DialogTitle>Error adding member</DialogTitle>
            <DialogDescription className="text-destructive">{step.message}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={onClose}>OK</Button>
          </DialogFooter>
        </>
      );
      break;
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>{content}</DialogContent>
    </Dialog>
  );
}

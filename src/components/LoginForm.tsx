// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

import ExternalLink from "../widgets/ExternalLink";
import PasswordField from "../widgets/PasswordField";

import * as C from "../constants";
import LoadingIndicator from "../widgets/LoadingIndicator";

type TextFieldProps = React.ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string;
};

export function TextField({ id, label, error, ...props }: TextFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={!!error || undefined} aria-describedby={error ? errorId : undefined} {...props} />
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function AdvancedSettings(props: {
  id: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  server: string;
  onServerChange: (server: string) => void;
  error?: string;
}) {
  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={`${props.id}-advanced`}>Advanced settings</Label>
        <Switch id={`${props.id}-advanced`} checked={props.open} onCheckedChange={props.onOpenChange} />
      </div>
      {props.open && (
        <TextField
          id={`${props.id}-server`}
          type="url"
          label="Server URL"
          placeholder="https://"
          error={props.error}
          value={props.server}
          onChange={(e) => props.onServerChange(e.target.value)}
        />
      )}
    </div>
  );
}

export function DerivingIndicator() {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <LoadingIndicator />
      <p className="text-sm text-muted-foreground">Deriving encryption data...</p>
    </div>
  );
}

export function ErrorAlert(props: { children: React.ReactNode }) {
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertDescription>{props.children}</AlertDescription>
    </Alert>
  );
}

interface FormErrors {
  errorEmail?: string;
  errorPassword?: string;
  errorEncryptionPassword?: string;
  errorServer?: string;
}

interface PropsType {
  onSubmit: (username: string, password: string, serviceApiUrl?: string) => void;
  loading?: boolean;
  error?: Error;
}

export default function LoginForm(props: PropsType) {
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [server, setServer] = React.useState("");
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [errors, setErrors] = React.useState<FormErrors>({});

  function generateEncryption(e: React.FormEvent<any>) {
    e.preventDefault();
    const errors: FormErrors = {};
    const fieldRequired = "This field is required!";
    if (!username) {
      errors.errorEmail = fieldRequired;
    } else if (username.includes("@")) {
      errors.errorEmail = "Please use your username (not email)";
    }
    if (!password) {
      errors.errorPassword = fieldRequired;
    }

    if (!import.meta.env.DEV) {
      if (showAdvanced && !server.startsWith("https://")) {
        errors.errorServer = "Server URI must start with https://";
      }
    }

    if (Object.keys(errors).length) {
      setErrors(errors);
      return;
    } else {
      setErrors({});
    }

    props.onSubmit(username, password, showAdvanced ? server : undefined);
  }

  if (props.loading) {
    return <DerivingIndicator />;
  }

  return (
    <form className="grid gap-4" onSubmit={generateEncryption} noValidate>
      <TextField
        id="username"
        type="text"
        label="Username"
        autoComplete="username"
        error={errors.errorEmail}
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <div className="grid gap-2">
        <PasswordField
          error={!!errors.errorPassword}
          helperText={errors.errorPassword}
          label="Password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <ExternalLink href={C.forgotPassword} className="w-fit text-sm text-link hover:underline">
          Forgot password?
        </ExternalLink>
      </div>
      <AdvancedSettings
        id="login"
        open={showAdvanced}
        onOpenChange={setShowAdvanced}
        server={server}
        onServerChange={setServer}
        error={errors.errorServer}
      />

      {props.error && <ErrorAlert>{props.error.message}</ErrorAlert>}

      <Button type="submit" className="w-full" disabled={props.loading}>
        Log In
      </Button>
    </form>
  );
}

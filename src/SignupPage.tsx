// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import * as Etebase from "etebase";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import { routeResolver } from "./App";

import PasswordField from "./widgets/PasswordField";
import { AdvancedSettings, DerivingIndicator, ErrorAlert, TextField } from "./components/LoginForm";
import { AuthLayout, authLinkClass } from "./LoginPage";

import { Redirect } from "react-router";
import { useCredentials } from "./credentials";
import { startTask, PASSWORD_MIN_LENGTH, enforcePasswordRules } from "./helpers";
import { login } from "./store/actions";
import { Link } from "react-router-dom";

import * as C from "./constants";
import ExternalLink from "./widgets/ExternalLink";
import { useAppDispatch } from "./store";

interface FormErrors {
  username?: string;
  email?: string;
  password?: string;
  server?: string;

  general?: string;
}

export default function SignupPage() {
  const credentials = useCredentials();
  const dispatch = useAppDispatch();
  const [username, setUsername] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [server, setServer] = React.useState("");
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [errors, setErrors] = React.useState<FormErrors>({});

  if (credentials) {
    return <Redirect to={routeResolver.getRoute("wizard")} />;
  }

  async function signup(e: React.FormEvent<any>) {
    e.preventDefault();
    try {
      const errors: FormErrors = {};
      const fieldRequired = "This field is required!";
      if (!username) {
        errors.username = fieldRequired;
      }
      if (!email) {
        errors.email = fieldRequired;
      }
      if (!password) {
        errors.password = fieldRequired;
      } else {
        const passwordRulesError = enforcePasswordRules(password);
        if (passwordRulesError) {
          errors.password = passwordRulesError;
        }
      }

      if (!import.meta.env.DEV) {
        if (showAdvanced && !server.startsWith("https://")) {
          errors.server = "Server URI must start with https://";
        }
      }

      if (Object.keys(errors).length) {
        setErrors(errors);
        return;
      } else {
        setErrors({});
      }

      setLoading(true);
      const serverUrl = showAdvanced ? server : C.defaultServerUrl;
      const user: Etebase.User = {
        username,
        email,
      };
      const etebase = await startTask(async () => {
        return await Etebase.Account.signup(user, password, serverUrl);
      });
      dispatch(login(etebase));
    } catch (e) {
      const errors: FormErrors = {};
      if (e instanceof Etebase.HttpError && e.content) {
        let found = false;
        if (e.content.errors) {
          for (const field of e.content.errors) {
            if (field.field === "user.username") {
              errors.username = field.detail;
              found = true;
            } else if (field.field === "user.email") {
              errors.email = field.detail;
              found = true;
            } else if (!field.field) {
              errors.general = field.detail;
              found = true;
            }
          }
        }

        if (!found) {
          errors.general = e.content.detail ?? e.toString();
        }
      } else {
        errors.general = e.toString();
      }
      setErrors(errors);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle={
        <>
          Already have an account?{" "}
          <Link to={routeResolver.getRoute("home")} className={authLinkClass}>
            Log in
          </Link>
        </>
      }
    >
      {loading ? (
        <DerivingIndicator />
      ) : (
        <form className="grid gap-4" onSubmit={signup} noValidate>
          <Alert>
            <InfoIcon />
            <AlertDescription>
              <a href={C.pricing} className="text-inherit hover:underline">
                You are signing up for a free trial. Click here for pricing information.
              </a>
            </AlertDescription>
          </Alert>

          <TextField
            id="signup-username"
            type="text"
            label="Username"
            autoComplete="username"
            error={errors.username}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <TextField
            id="signup-email"
            type="email"
            label="Email"
            autoComplete="email"
            error={errors.email}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <PasswordField
            error={!!errors.password}
            helperText={errors.password}
            label="Password"
            name="password"
            autoComplete="new-password"
            inputProps={{
              minLength: PASSWORD_MIN_LENGTH,
            }}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <AdvancedSettings
            id="signup"
            open={showAdvanced}
            onOpenChange={setShowAdvanced}
            server={server}
            onServerChange={setServer}
            error={errors.server}
          />

          {errors.general && <ErrorAlert>{errors.general}</ErrorAlert>}

          <Alert>
            <TriangleAlertIcon />
            <AlertDescription>
              <p>
                Please make sure you remember your password, as it <em>can't</em> be recovered if lost!
              </p>
            </AlertDescription>
          </Alert>

          <p className="text-sm text-muted-foreground">
            By signing up you agree to our{" "}
            <ExternalLink href={C.terms} className={authLinkClass}>
              terms of service
            </ExternalLink>
            .
          </p>

          <Button type="submit" className="w-full" disabled={loading}>
            Sign Up
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

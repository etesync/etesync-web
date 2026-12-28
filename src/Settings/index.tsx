// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import * as Etebase from "etebase";
import { useSelector } from "react-redux";

import { ExternalLinkIcon, KeyRoundIcon, TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import type { StoreState } from "../store";
import { setSettings, login, pushMessage } from "../store/actions";

import Container from "../widgets/Container";
import AppBarOverride from "../widgets/AppBarOverride";
import PrettyFingerprint from "../widgets/PrettyFingerprint";
import { useCredentials } from "../credentials";
import ConfirmationDialog from "../widgets/ConfirmationDialog";
import PasswordField from "../widgets/PasswordField";
import { PASSWORD_MIN_LENGTH, startTask, enforcePasswordRules } from "../helpers";
import { useAppDispatch } from "../store";
import DefaultCalendarSetting from "../Calendars/DefaultCalendarSetting";
import TimeZoneClocks from "../Calendars/TimeZoneClocks";

function SecurityFingerprint() {
  const etebase = useCredentials()!;
  const inviteMgr = etebase.getInvitationManager();
  const publicKey = inviteMgr.pubkey;

  return <PrettyFingerprint publicKey={publicKey} />;
}

interface ChangePasswordFormErrors {
  oldPassword?: string;
  newPassword?: string;

  general?: string;
}

function ChangePassword() {
  const etebase = useCredentials()!;
  const dispatch = useAppDispatch();
  const [showDialog, setShowDialog] = React.useState(false);
  const [oldPassword, setOldPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [errors, setErrors] = React.useState<ChangePasswordFormErrors>({});

  function handleInputChange(func: (value: string) => void) {
    return (event: React.ChangeEvent<any>) => {
      func(event.target.value);
    };
  }

  async function onChangePassword() {
    try {
      const fieldNotEmpty = "Password can't be empty.";
      const errors: ChangePasswordFormErrors = {};
      if (!oldPassword) {
        errors.oldPassword = fieldNotEmpty;
      }
      if (!newPassword) {
        errors.newPassword = fieldNotEmpty;
      } else {
        const passwordRulesError = enforcePasswordRules(newPassword);
        if (passwordRulesError) {
          errors.newPassword = passwordRulesError;
        }
      }

      setErrors(errors);
      if (Object.keys(errors).length > 0) {
        return;
      }

      await startTask(async () => {
        const serverUrl = etebase.serverUrl;
        const username = etebase.user.username;
        try {
          const etebase = await Etebase.Account.login(username, oldPassword, serverUrl);
          await etebase.logout();
        } catch (e) {
          if (e instanceof Etebase.UnauthorizedError) {
            setErrors({ oldPassword: "Error: wrong encryption password." });
          } else {
            setErrors({ oldPassword: e.toString() });
          }
          return;
        }

        try {
          await etebase.changePassword(newPassword);
          dispatch(login(etebase));
          dispatch(pushMessage({ message: "Password successfully changed.", severity: "success" }));
          setShowDialog(false);
        } catch (e) {
          setErrors({ newPassword: e.toString() });
        }
      });
    } finally {
      // Cleanup
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setShowDialog(true)}>
        <KeyRoundIcon />
        Change Password
      </Button>
      <ConfirmationDialog
        title="Change Password"
        key={String(showDialog)}
        open={showDialog}
        onOk={onChangePassword}
        onCancel={() => setShowDialog(false)}
      >
        <div className="grid gap-4">
          <PasswordField
            error={!!errors.oldPassword}
            helperText={errors.oldPassword}
            label="Current Password"
            autoComplete="current-password"
            value={oldPassword}
            onChange={handleInputChange(setOldPassword)}
          />
          <PasswordField
            error={!!errors.newPassword}
            helperText={errors.newPassword}
            label="New Password"
            autoComplete="new-password"
            inputProps={{
              minLength: PASSWORD_MIN_LENGTH,
            }}
            value={newPassword}
            onChange={handleInputChange(setNewPassword)}
          />
          {errors.general && (
            <Alert variant="destructive">
              <AlertDescription>{errors.general}</AlertDescription>
            </Alert>
          )}

          <Alert>
            <TriangleAlertIcon />
            <AlertDescription>
              <p>
                Please make sure you remember your password, as it <em>can't</em> be recovered if lost!
              </p>
            </AlertDescription>
          </Alert>
        </div>
      </ConfirmationDialog>
    </>
  );
}

function SettingsSection(props: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{props.title}</h2>
      <div className="flex flex-col divide-y rounded-lg border">{props.children}</div>
    </section>
  );
}

function SettingsRow(props: { title: string; titleId?: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="grid gap-1">
        <h3 id={props.titleId} className="text-sm font-medium">
          {props.title}
        </h3>
        {props.description && <p className="text-sm text-muted-foreground">{props.description}</p>}
      </div>
      <div className="shrink-0">{props.children}</div>
    </div>
  );
}

export default React.memo(function Settings() {
  const etebase = useCredentials();
  const dispatch = useAppDispatch();
  const settings = useSelector((state: StoreState) => state.settings);

  function handleChange(name: string, value: string) {
    dispatch(setSettings({ ...settings, [name]: value }));
  }

  return (
    <>
      <AppBarOverride title="Settings" />
      <Container className="max-w-3xl">
        <div className="flex flex-col gap-8">
          {etebase && (
            <SettingsSection title="Account">
              <div className="grid gap-3 p-4">
                <div className="grid gap-1">
                  <h3 className="text-sm font-medium">Security Fingerprint</h3>
                  <p className="text-sm text-muted-foreground">
                    Others can compare this with what they see when sharing with you.
                  </p>
                </div>
                <SecurityFingerprint />
              </div>
              <SettingsRow
                title="Account Dashboard"
                description="Change your payment info, plan and other account settings"
              >
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      const url = await etebase!.getDashboardUrl();
                      window.open(url, "_blank", "noopener,noreferrer");
                    } catch (e) {
                      dispatch(pushMessage({ message: e.message, severity: "error" }));
                    }
                  }}
                >
                  <ExternalLinkIcon />
                  Open Dashboard
                </Button>
              </SettingsRow>
              <SettingsRow title="Password" description="Change the password you use to log in and encrypt your data">
                <ChangePassword />
              </SettingsRow>
            </SettingsSection>
          )}

          {etebase && (
            <SettingsSection title="Calendar">
              <SettingsRow
                title="Default calendar"
                titleId="settings-default-calendar-label"
                description="New events are added to this calendar unless you pick another one"
              >
                <DefaultCalendarSetting etebase={etebase} labelledBy="settings-default-calendar-label" />
              </SettingsRow>
              <div className="flex flex-col gap-3 p-4">
                <div className="grid gap-1">
                  <h3 className="text-sm font-medium">Time zones</h3>
                  <p className="text-sm text-muted-foreground">
                    Clocks for these appear in the calendar's sidebar, and the first two next to the hours in the week
                    and day views
                  </p>
                </div>
                <TimeZoneClocks className="w-full sm:max-w-sm" />
              </div>
            </SettingsSection>
          )}

          <SettingsSection title="Look & Feel">
            <SettingsRow
              title="Locale"
              titleId="settings-locale-label"
              description="Controls how dates and times are formatted"
            >
              <Select value={settings.locale} onValueChange={(value) => handleChange("locale", value)}>
                <SelectTrigger aria-labelledby="settings-locale-label" className="w-full sm:w-60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en-gb">English (United Kingdom)</SelectItem>
                  <SelectItem value="en-us">English (United States)</SelectItem>
                </SelectContent>
              </Select>
            </SettingsRow>
            <SettingsRow
              title="Dark mode"
              titleId="settings-dark-mode-label"
              description="Follow the system or pick a theme"
            >
              <Select
                value={settings.darkModeUserSelection}
                onValueChange={(value) => handleChange("darkModeUserSelection", value)}
              >
                <SelectTrigger aria-labelledby="settings-dark-mode-label" className="w-full sm:w-60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto</SelectItem>
                  <SelectItem value="dark">Dark</SelectItem>
                  <SelectItem value="light">Light</SelectItem>
                </SelectContent>
              </Select>
            </SettingsRow>
          </SettingsSection>
        </div>
      </Container>
    </>
  );
});

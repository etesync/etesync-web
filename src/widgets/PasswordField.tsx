// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PropsType = Omit<React.ComponentProps<"input">, "type"> & {
  helperText?: string;
  label?: string;
  error?: boolean;
  inputProps?: React.ComponentProps<"input">;
};

export default function PasswordField(props: PropsType) {
  const [showPassword, setShowPassword] = React.useState(false);
  const generatedId = React.useId();
  const { helperText, label, style, className, id, error, inputProps, ...rest } = props;
  const inputId = `password-field-${id ?? generatedId}`;
  const helperId = `${inputId}-helper`;

  return (
    <div className={cn("grid gap-2", className)} style={style}>
      {label && <Label htmlFor={inputId}>{label}</Label>}
      <div className="relative">
        <Input
          {...inputProps}
          {...rest}
          id={inputId}
          type={showPassword ? "text" : "password"}
          className="pr-10"
          aria-invalid={error || undefined}
          aria-describedby={helperText ? helperId : undefined}
        />
        <button
          type="button"
          aria-label="Toggle password visibility"
          title="Toggle password visibility"
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
          onClick={() => setShowPassword(!showPassword)}
        >
          {showPassword ? <EyeIcon className="size-4" /> : <EyeOffIcon className="size-4" />}
        </button>
      </div>
      {helperText && (
        <p id={helperId} className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground")}>
          {helperText}
        </p>
      )}
    </div>
  );
}

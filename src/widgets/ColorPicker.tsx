// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { CheckIcon } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface PropsType {
  color: string;
  defaultColor: string;
  label?: string;
  placeholder?: string;
  error?: string;
  onChange: (color: string) => void;
}

const colors = [
  "#F44336",
  "#E91E63",
  "#673AB7",
  "#3F51B5",
  "#2196F3",
  "#03A9F4",
  "#4CAF50",
  "#8BC34A",
  "#FFEB3B",
  "#FF9800",
];

export default function ColorPicker(props: PropsType) {
  const color = props.color;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {colors.map((colorOption) => (
          <button
            type="button"
            key={colorOption}
            aria-label={colorOption}
            title={colorOption}
            className="flex size-9 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ backgroundColor: colorOption }}
            onClick={() => props.onChange(colorOption)}
          >
            {color.toUpperCase() === colorOption && <CheckIcon className="size-4 drop-shadow" />}
          </button>
        ))}
      </div>
      <div className="flex items-end gap-3">
        <div className="size-9 shrink-0 rounded-full border" style={{ backgroundColor: color || props.defaultColor }} />
        <div className="grid flex-1 gap-2">
          <Label htmlFor="color-picker-input">{props.label ?? "Color"}</Label>
          <Input
            id="color-picker-input"
            aria-invalid={!!props.error || undefined}
            onChange={(event) => props.onChange(event.currentTarget.value)}
            placeholder={props.placeholder ?? "E.g. #aabbcc"}
            value={color}
          />
        </div>
      </div>
      {props.error && <p className={cn("text-sm text-destructive")}>{props.error}</p>}
    </div>
  );
}

// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import * as zones from "../data/zones.json";
const zonelist = Object.keys(zones.zones).sort();

interface PropsType {
  value: string | null;
  onChange: (value: string) => void;
  className?: string;
  style?: React.CSSProperties;
  /** Rendered instead of the labelled button. */
  trigger?: React.ReactElement;
}

function zoneLabel(zone: string) {
  return zone.replace(/_/g, " ");
}

export default React.memo(function TimezonePicker(props: PropsType) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();

  return (
    <div className={cn("grid gap-2", props.className)} style={props.style}>
      {!props.trigger && <Label htmlFor={id}>Timezone</Label>}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          {props.trigger ?? (
            <Button
              id={id}
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="justify-between font-normal"
            >
              {props.value ? zoneLabel(props.value) : "Select a timezone"}
              <ChevronsUpDownIcon className="opacity-50" />
            </Button>
          )}
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
          <Command>
            <CommandInput placeholder="Search timezones" />
            <CommandList>
              <CommandEmpty>No timezone found.</CommandEmpty>
              {zonelist.map((zone) => (
                <CommandItem
                  key={zone}
                  value={zoneLabel(zone)}
                  onSelect={() => {
                    props.onChange(zone);
                    setOpen(false);
                  }}
                >
                  <CheckIcon className={cn(props.value === zone ? "opacity-100" : "opacity-0")} />
                  {zoneLabel(zone)}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
});

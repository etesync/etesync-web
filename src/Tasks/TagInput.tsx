// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { XIcon } from "lucide-react";

import { badgeVariants } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface PropsType {
  id: string;
  value: string[];
  suggestions: string[];
  onChange: (tags: string[]) => void;
}

export default function TagInput(props: PropsType) {
  const { id, value, suggestions, onChange } = props;
  const [text, setText] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const chipRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const listId = `${id}-suggestions`;

  function addTag(raw: string) {
    const tag = raw.trim();
    if (tag && !value.includes(tag)) {
      onChange([...value, tag]);
    }
    setText("");
  }

  function removeTag(index: number) {
    onChange(value.filter((_, i) => i !== index));
    const next = chipRefs.current[index - 1];
    if (next) {
      next.focus();
    } else {
      inputRef.current?.focus();
    }
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(text);
    } else if (e.key === "Backspace" && text === "" && value.length > 0) {
      e.preventDefault();
      chipRefs.current[value.length - 1]?.focus();
    }
  }

  function handleChipKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      removeTag(index);
    }
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: clicking the padding only forwards focus to the input
    // biome-ignore lint/a11y/noStaticElementInteractions: see above
    <div
      className="flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1.5 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          inputRef.current?.focus();
        }
      }}
    >
      {value.map((tag, i) => (
        <button
          key={tag}
          ref={(el) => {
            chipRefs.current[i] = el;
          }}
          type="button"
          title={`Remove ${tag}`}
          className={cn(
            badgeVariants({ variant: "secondary" }),
            "cursor-pointer gap-1 pr-1.5 text-sm font-normal hover:bg-secondary/70"
          )}
          onClick={() => removeTag(i)}
          onKeyDown={(e) => handleChipKeyDown(e, i)}
        >
          {tag}
          <XIcon className="text-muted-foreground" aria-hidden />
        </button>
      ))}
      <input
        ref={inputRef}
        id={id}
        list={listId}
        autoComplete="off"
        placeholder={value.length === 0 ? "Add tags" : undefined}
        className="h-6 min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleInputKeyDown}
        onBlur={() => addTag(text)}
      />
      <datalist id={listId}>
        {suggestions
          .filter((tag) => !value.includes(tag))
          .map((tag) => (
            <option key={tag} value={tag} />
          ))}
      </datalist>
    </div>
  );
}

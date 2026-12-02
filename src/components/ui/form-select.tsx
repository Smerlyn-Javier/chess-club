"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

export type SelectChoice = { value: string; label: string; disabled?: boolean };
const emptyValue = "__empty_choice__";

export function FormSelect({
  name,
  label,
  value,
  defaultValue,
  choices,
  onValueChange,
  required,
  disabled,
}: {
  name?: string;
  label: string;
  value?: string;
  defaultValue?: string;
  choices: readonly SelectChoice[];
  onValueChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  const [selection, setSelection] = useState(defaultValue ?? "");
  const hasEmpty = choices.some((choice) => choice.value === "");
  const encode = (v: string | undefined) =>
    v === "" && hasEmpty ? emptyValue : v;
  return (
    <>
      <Select
        name={hasEmpty ? undefined : name}
        value={encode(value)}
        defaultValue={encode(defaultValue ?? (hasEmpty ? "" : undefined))}
        onValueChange={(v) => {
          const next = v === emptyValue ? "" : v;
          setSelection(next);
          onValueChange?.(next);
        }}
        required={required && !hasEmpty}
        disabled={disabled}
      >
        <SelectTrigger
          aria-label={label}
          aria-required={required}
          className="w-full min-w-0"
        >
          <SelectValue placeholder="Seleccionar…" />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectGroup>
            {choices.map((choice) => (
              <SelectItem
                key={choice.value}
                value={encode(choice.value)!}
                disabled={choice.disabled}
              >
                {choice.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {hasEmpty && name && (
        <input
          type="hidden"
          name={name}
          value={value ?? selection}
          disabled={disabled}
        />
      )}
    </>
  );
}

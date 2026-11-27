"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { es } from "react-day-picker/locale";
import { Input } from "./input";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export function DateField({
  label,
  name,
  value,
  defaultValue = "",
  onValueChange,
  required,
  withTime,
}: {
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  required?: boolean;
  withTime?: boolean;
}) {
  const [draft, setDraft] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const text = value ?? draft;
  const date = new Date(text.slice(0, 10) + "T12:00:00");
  const selected = Number.isFinite(+date) ? date : undefined;
  function update(next: string) {
    setDraft(next);
    onValueChange?.(next);
  }
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Input
        aria-label={label}
        name={name}
        required={required}
        value={text}
        placeholder={withTime ? "AAAA-MM-DD HH:mm" : "AAAA-MM-DD"}
        pattern={
          withTime
            ? "[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}"
            : "[0-9]{4}-[0-9]{2}-[0-9]{2}"
        }
        onChange={(event) => update(event.target.value)}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label={"Abrir calendario de " + label}
          >
            <CalendarDays data-icon="inline-start" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-auto p-0">
          <Calendar
            mode="single"
            locale={es}
            selected={selected}
            defaultMonth={selected}
            onSelect={(day) => {
              if (!day) return;
              const ymd = new Intl.DateTimeFormat("sv-SE").format(day);
              update(withTime ? ymd + (text.slice(10) || " ") : ymd);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

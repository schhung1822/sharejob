"use client";

import * as React from "react";
import { ArrowDown01Icon, Cancel01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
export { ToneBadge, CAMPAIGN_STATUS, MESSAGE_STATUS, CHANNEL_LABEL, PURPOSE_LABEL, type Tone } from "./badges";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export type Option = { value: string; label: string; hint?: string };

/** Chọn nhiều có tìm kiếm (Popover + Command). */
export function MultiSelect({
  id,
  options,
  value,
  onChange,
  placeholder = "Chọn...",
  emptyText = "Không có kết quả.",
}: {
  id?: string;
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const selected = options.filter((o) => value.includes(o.value));
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div className="flex flex-col gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className="h-10 w-full justify-between font-normal"
            aria-expanded={open}
          >
            <span className={cn("truncate", !selected.length && "text-muted-foreground")}>
              {selected.length ? `${selected.length} mục đã chọn` : placeholder}
            </span>
            <Icon icon={ArrowDown01Icon} className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
          <Command>
            <CommandInput placeholder="Tìm..." />
            <CommandList>
              <CommandEmpty>{emptyText}</CommandEmpty>
              <CommandGroup>
                {options.map((o) => (
                  <CommandItem key={o.value} value={`${o.label} ${o.hint ?? ""}`} onSelect={() => toggle(o.value)}>
                    <span
                      className={cn(
                        "flex size-4 items-center justify-center rounded border",
                        value.includes(o.value) ? "border-primary bg-primary text-primary-foreground" : "border-input",
                      )}
                    >
                      {value.includes(o.value) ? <Icon icon={Tick02Icon} size={12} /> : null}
                    </span>
                    <span className="truncate">{o.label}</span>
                    {o.hint ? <span className="ml-auto text-xs text-muted-foreground">{o.hint}</span> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {selected.length ? (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((o) => (
            <span
              key={o.value}
              className="inline-flex h-7 items-center gap-1 rounded-4xl bg-primary/10 pr-1 pl-3 text-xs font-medium text-primary"
            >
              {o.label}
              <button
                type="button"
                onClick={() => toggle(o.value)}
                className="flex size-5 items-center justify-center rounded-full hover:bg-primary/15"
                aria-label={`Bỏ ${o.label}`}
              >
                <Icon icon={Cancel01Icon} size={12} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}


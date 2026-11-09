"use client";

import * as React from "react";
import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

/** Chọn 1 mục có ô tìm kiếm (danh sách dài như trường học). */
export function Combobox({
  id,
  value,
  onChange,
  options,
  placeholder = "Chọn...",
  allLabel,
  className,
  invalid,
  "aria-describedby": describedBy,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ id: string; name: string }>;
  placeholder?: string;
  allLabel?: string;
  className?: string;
  /** Đánh dấu lỗi (aria-invalid + viền đỏ). */
  invalid?: boolean;
  /** Id phần mô tả/lỗi liên kết với nút chọn (Field truyền xuống). */
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const current = options.find((o) => o.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn("h-10 w-full justify-between font-normal", !current && "text-muted-foreground", className)}
        >
          <span className="truncate">{current?.name ?? (value === "" && allLabel ? allLabel : placeholder)}</span>
          <Icon icon={ArrowDown01Icon} className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(380px,90vw)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Tìm..." />
          <CommandList>
            <CommandEmpty>Không tìm thấy.</CommandEmpty>
            <CommandGroup>
              {allLabel ? (
                <CommandItem
                  value="__all__"
                  onSelect={() => {
                    onChange("");
                    setOpen(false);
                  }}
                >
                  <Icon icon={Tick02Icon} className={value === "" ? "opacity-100" : "opacity-0"} />
                  {allLabel}
                </CommandItem>
              ) : null}
              {options.map((o) => (
                <CommandItem
                  key={o.id}
                  value={`${o.name} ${o.id}`}
                  onSelect={() => {
                    onChange(o.id);
                    setOpen(false);
                  }}
                >
                  <Icon icon={Tick02Icon} className={value === o.id ? "opacity-100" : "opacity-0"} />
                  <span className="truncate">{o.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
